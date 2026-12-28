"use strict";
// Resolve only from trusted build records. Never interpret the comment as configuration.
const C = require("./codec.js");
const R = require("./report.js");
const { isDeepStrictEqual } = require("node:util");
const examples = require("../examples/catalog.json");

function combine(books) {
  const book = {};
  for (const source of books) {
    for (const [id, entry] of Object.entries(C.validateBook(source))) {
      if (book[id] && !isDeepStrictEqual(book[id], entry)) throw Error("同号构建的身份或词典冲突 " + id);
      book[id] = entry;
    }
  }
  return book;
}

function inputText(input) {
  if (typeof input === "string") return input;
  if (!Array.isArray(input)) throw Error("输入应为评论文字或评论数组");
  let length = 0;
  const rows = [];
  for (const item of input) {
    const s = typeof item === "string" ? item : item?.text;
    if (typeof s !== "string") throw Error("评论缺少文字字段");
    length += s.length + (rows.length ? 1 : 0);
    if (length > 262144) throw Error("评论批次过大");
    rows.push(s);
  }
  // A space or newline may occur inside one code. Different comments must never join.
  return rows.join("\u001e");
}

function indexTargets(book, targets) {
  if (!Array.isArray(targets)) throw Error("目标构建应为编号数组");
  const byGame = new Map();
  for (const id of targets) {
    const entry = book[id];
    if (!Number.isInteger(id) || !entry || entry.demo) throw Error("目标构建未登记或为演示数据");
    if (!byGame.has(entry.game)) byGame.set(entry.game, { ids: new Set(), channels: new Map() });
    const t = byGame.get(entry.game);
    t.ids.add(id);
    if (!t.channels.has(entry.channel)) t.channels.set(entry.channel, new Set());
    t.channels.get(entry.channel).add(id);
  }
  return byGame;
}

function compareTarget(entry, id, t, book) {
  if (!entry) return { status: "unknown" };
  if (entry.demo) return { status: "demo" };
  if (!t) return { status: "unverified" };
  if (t.ids.has(id)) return { status: "target" };
  // A staggered rollout can leave a second channel on the previous version.
  // Prefer a known successor on the same channel without splitting matching reports.
  const candidates = Array.from(t.channels.get(entry.channel) || t.ids);
  const sameVersion = candidates.filter((n) => book[n].version === entry.version);
  return sameVersion.length
    ? { status: "other_build", compare: sameVersion }
    : { status: "other_version", compare: candidates };
}

function band(table, x) {
  return [x, C.bound(table, x)];
}

function evidence(p, row, entry, report) {
  const s = {
    report,
    release: row.release,
    sceneId: p.scene,
    actionId: p.action,
    profile: entry?.profiles?.[p.profile] ?? null,
    profileId: p.profile,
  };
  if (row.os) s.os = C.osNames[row.os];
  if (row.ram) s.memory = C.ramNames[row.ram];
  if (p.preset !== undefined) s.preset = p.preset;
  if (p.route !== undefined) s.route = p.route;
  if (p.rate > 12) s.estimatedFps = C.hz[p.rate];
  else s.targetFps = C.hz[p.rate] || null;
  if (p.kind === "base") {
    s.fps = p.seconds ? p.fps : null;
    s.sampleAtLeast1s = !!p.seconds;
    return s;
  }
  if (p.kind === "slow") {
    s.fps = p.fps;
    if (p.fps === 255) s.fpsAtLeast = true;
    s.spanSeconds = band(C.spans, p.span);
    s.slowPercent = p.share === 100 ? 100 : band(C.shares, p.share);
  } else {
    s.gapMs = band(C.gaps, p.gap);
    s.hits = p.hits;
    if (p.hits === 7) s.hitsAtLeast = true;
    s.ageSeconds = p.compact ? null : p.recent ? [0, 5] : band(C.ages, p.age);
  }
  if (p.part && p.part !== 13 && (p.part !== 15 || p.cost)) s.costMs = band(C.costs, p.cost);
  return s;
}

// Distinct channels share a symptom only after the original per-build names resolve.
// A different build of the same version is separate evidence for comparison.
function triage(input, { book = {}, targets = [], details = false, demo = false } = {}) {
  C.validateBook(book);
  for (const [id, e] of Object.entries(book)) {
    if (demo ? !isDeepStrictEqual(e, examples[id]) : e.demo || examples[id])
      throw Error("正式词典与内置演示数据必须隔离");
  }
  const byGame = indexTargets(book, targets);
  const { rows, repeat, errors } = C.scan(inputText(input), book);
  const versions = new Map();
  let incidents = 0;
  rows.forEach((row, i) => {
    const id = row.release,
      e = C.catalogEntry(book, id);
    const t = e && byGame.get(e.game),
      { status, compare } = compareTarget(e, id, t, book);
    const key = JSON.stringify(e ? [e.game, e.version, status] : [id]);
    if (!versions.has(key)) {
      const v = {
        game: e?.game ?? null,
        version: e?.version ?? null,
        status,
        builds: new Map(),
        issues: new Map(),
        baselines: [],
      };
      versions.set(key, v);
    }
    const v = versions.get(key);
    if (compare) {
      v.targetBuilds = Array.from(new Set([...(v.targetBuilds || []), ...compare]));
      v.compareTo = Array.from(new Set(v.targetBuilds.map((n) => book[n].version)));
    }
    if (!v.builds.has(id))
      v.builds.set(
        id,
        details && e ? { release: id, channel: e.channel, artifact: e.artifact } : { release: id },
      );
    for (const p of row.points) {
      const sample = evidence(p, row, e, i + 1);
      const scene = e?.scenes?.[p.scene] ?? null;
      if (p.kind === "base") {
        v.baselines.push({ scene, ...sample });
        continue;
      }
      incidents++;
      const action = e?.actions?.[p.action] ?? null;
      const complete = !!(scene && action && (!p.profile || sample.profile));
      const kind = p.kind === "hitch" && p.gap >= 5000 ? "interruption" : p.kind;
      const sig = JSON.stringify([
        scene,
        action,
        kind,
        p.part,
        complete ? null : [id, p.scene, p.action, p.preset, p.route, p.profile],
      ]);
      if (!v.issues.has(sig)) {
        const point = R.publicPoint(p, e);
        v.issues.set(sig, {
          scene,
          action,
          kind,
          part: p.part,
          phase: C.phases[p.part],
          complete,
          priority: 0,
          test: point.suggestion,
          samples: [],
        });
      }
      const issue = v.issues.get(sig);
      issue.priority = Math.max(issue.priority, R.priority(p));
      issue.samples.push(sample);
    }
  });
  const results = Array.from(versions.values(), (v) => {
    v.builds = Array.from(v.builds.values());
    v.issues = Array.from(v.issues.values());
    for (const g of v.issues) {
      g.reports = new Set(g.samples.map((s) => s.report)).size;
      g.buildCount = new Set(g.samples.map((s) => s.release)).size;
    }
    v.issues.sort((a, b) => b.priority - a.priority || b.reports - a.reports);
    return v;
  });
  // Never put an older or unverified build ahead of a selected target purely because
  // its comment arrived first or its reported stall was longer.
  const order = ["target", "other_build", "other_version", "unverified", "unknown", "demo"];
  results.sort(
    (a, b) =>
      order.indexOf(a.status) - order.indexOf(b.status) ||
      (b.issues[0]?.priority ?? 0) - (a.issues[0]?.priority ?? 0),
  );
  return {
    schema: 1,
    counts: { unique: rows.length, repeated: repeat, damaged: errors.length, incidents },
    results,
    ...(errors.length ? { errors } : {}),
  };
}

module.exports = { triage, combine };
