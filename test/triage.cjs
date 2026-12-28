"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { triage, combine } = require("../src/triage.cjs");
const C = require("../src/codec.js");
const demo = require("../examples/catalog.json");
const { analyze } = require("../scripts/ai.cjs");
const ref = demo[2364];
const entry = (n, version, channel, game = "云海") => ({
  ...ref,
  demo: false,
  game,
  version,
  channel,
  artifact: "build-" + n,
});
const book = {
  731: entry(731, "1.10", "网页"),
  732: entry(732, "1.10", "单机"),
  733: entry(733, "1.10", "网页"),
  734: entry(734, "1.9", "单机"),
  735: entry(735, "1.10", "网页", "溪谷"),
  736: entry(736, "1.10", "单机", "飞鱼"),
  737: { ...entry(737, "1.10", "体验"), scenes: { ...ref.scenes, 1: "地库" } },
};
const targets = [731, 732, 735, 737];
const hit = {
  kind: "hitch",
  scene: 1,
  action: 1,
  rate: 6,
  profile: 1,
  part: 2,
  gap: 142,
  cost: 100,
  hits: 1,
  age: 1,
};
const code = (release, point = hit, second = null, system = 0) =>
  C.encode({ release, os: system, ram: 0, points: second ? [point, second] : [point] }, book);
const hidden = "NEVER_ECHO_COMMENT";
const sample = code(731);
const stream = [
  code(734),
  { text: "评论 " + hidden + " --book secret " + " " + sample, account: "secret" },
  sample.toLowerCase(),
  code(732, { ...hit, rate: 9, profile: 2 }, null, 1),
  code(733),
  code(735),
  code(736),
  code(737),
  code(8191),
  sample.slice(0, -1),
];
const batch = triage(stream, { book, targets });
assert.deepEqual(batch.counts, { unique: 8, repeated: 1, damaged: 1, incidents: 8 });
assert(!JSON.stringify(batch).includes(hidden));
assert(!JSON.stringify(batch).includes("secret"));
assert(!JSON.stringify(batch).includes(sample));
const pick = (status, game = "云海") => batch.results.find((r) => r.game === game && r.status === status);
const active = pick("target");
assert.equal(batch.results[0].status, "target");
assert.equal(active.issues[0].buildCount, 2);
assert.equal(active.version, "1.10");
assert.equal(active.issues.length, 2);
assert.deepEqual(active.builds, [{ release: 731 }, { release: 732 }, { release: 737 }]);
assert.deepEqual(
  active.issues.map((g) => g.scene),
  ["起重台", "地库"],
);
assert.equal(active.issues[0].reports, 2);
assert.deepEqual(
  active.issues[0].samples.map((s) => s.targetFps),
  [60, 120],
);
assert.deepEqual(
  active.issues[0].samples.map((s) => s.profile),
  ["标准画质", "节能画质"],
);
assert.equal(active.issues[0].samples[1].os, "安卓");
assert.equal(pick("other_build").builds[0].release, 733);
assert.deepEqual(pick("other_build").targetBuilds, [731]);
// A rollout to only one package does not make the older code a report on the other one.
const stagedBook = { ...book, 738: entry(738, "1.11", "网页") };
const staged = triage(sample, { book: stagedBook, targets: [732, 738] }).results[0];
assert.equal(staged.status, "other_version");
assert.deepEqual(staged.compareTo, ["1.11"]);
assert.deepEqual(staged.targetBuilds, [738]);
assert.equal(triage(sample, { book: stagedBook, targets: [732] }).results[0].status, "other_build");
assert.equal(pick("other_version").version, "1.9");
assert.deepEqual(pick("other_version").compareTo, ["1.10"]);
assert.equal(pick("target", "溪谷").issues.length, 1);
assert.equal(pick("unverified", "飞鱼").issues.length, 1);
assert.equal(pick("unknown", null).issues[0].scene, null);
assert.equal(pick("unknown", null).issues[0].complete, false);
assert.equal(batch.results.length, 6);
assert.equal(triage(sample, { book }).results[0].status, "unverified");
assert.equal(triage(sample, { book, targets: [734] }).results[0].status, "other_version");
assert.equal(triage(sample, { book, details: true }).results[0].builds[0].channel, "网页");
assert.throws(() => triage(sample, { book, targets: [999] }));
assert.throws(() => triage(sample, { book: demo }));
assert.throws(() => triage(sample, { book, demo: true }));
assert.throws(() => combine([book, { 731: entry(731, "1.11", "网页") }]));
assert.throws(() => combine([book, { 731: entry(731, "1.10", "网页", "溪谷") }]));
assert.deepEqual(combine([book, book]), book);
assert.equal(triage([sample.slice(0, 5), sample.slice(6)], { book }).counts.unique, 0);
assert.equal(triage(sample.replace(" ", "\n"), { book }).counts.unique, 1);
assert.equal(triage(sample.replace(/ /g, "-").toLowerCase(), { book }).counts.unique, 1);
assert.equal(
  triage(
    sample.replace(/[\x21-\x7e]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 65248)),
    { book },
  ).counts.unique,
  1,
);
assert.equal(triage([code(801), code(802)]).results.length, 2);
assert.throws(() => triage([{ other: sample }]));
assert.throws(() => triage([sample, "x".repeat(262144)]));
assert.throws(() => triage(Array(1001).fill(sample)));

const stalled = code(731, { ...hit, gap: 35000, hits: 8, age: 180 });
const slow = code(731, { ...hit, kind: "slow", span: 6, share: 100, fps: 15 });
const short = code(731, { kind: "base", seconds: 0.1, fps: 0, scene: 1, profile: 1, rate: 0 });
const mimic = code(731, { ...hit, rate: 13 });
const episode = triage([short, mimic, slow, stalled], { book, targets }).results[0];
assert.equal(episode.baselines[0].sampleAtLeast1s, false);
assert.equal(episode.baselines[0].fps, null);
assert.deepEqual(
  episode.issues.map((g) => g.kind),
  ["interruption", "slow", "hitch"],
);
assert.equal(episode.issues[0].samples[0].hitsAtLeast, true);
assert.equal(episode.issues[1].samples[0].slowPercent, 100);
assert.deepEqual(episode.issues[0].samples[0].gapMs, [30000, null]);
assert.deepEqual(episode.issues[1].samples[0].spanSeconds, [5, 10]);
assert.equal(episode.issues[2].samples[0].estimatedFps, 60);
assert.equal(episode.issues[2].samples[0].targetFps, undefined);
assert.equal(triage(code(731, hit, hit), { book }).results[0].issues[0].reports, 1);
const missing = triage(sample, { book: { 731: { ...book[731], presets: [] } } }).results[0];
assert.equal(missing.issues[0].complete, false);
assert.equal(missing.issues[0].samples[0].preset, 4);
const cases = require("./replay.cjs").run();
for (const r of cases) {
  const d = triage(r.code, { book: demo, demo: true });
  assert.equal(d.results[0].status, "demo");
  assert.equal(d.counts.unique, 1);
  assert.equal(d.counts.damaged, 0);
  assert.equal(d.counts.incidents, r.public.points.filter((p) => p.kind !== "base").length);
  assert.equal(
    d.results[0].baselines.length + d.results[0].issues.flatMap((g) => g.samples).length,
    r.public.points.length,
  );
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "game-code-ai-"));
const cli = (input, ...args) =>
  spawnSync(process.execPath, [path.resolve(__dirname, "../scripts/ai.cjs"), ...args], {
    input,
    encoding: "utf8",
    cwd: tmp,
  });
const save = (name, value) => fs.writeFileSync(path.join(tmp, name), JSON.stringify(value));
try {
  for (const [id, e] of Object.entries(book))
    save(id + ".json", { id: +id, book: { [id]: e }, sha256: "a".repeat(64) });
  save("targets.json", targets);
  save("book.json", book);
  const actual = cli(JSON.stringify(stream), "--registry", tmp, "--json");
  assert.equal(actual.status, 2);
  assert.deepEqual(JSON.parse(actual.stdout), JSON.parse(JSON.stringify(batch)));
  assert.equal(cli(sample, "--book", "book.json", "--targets", "targets.json").status, 0);
  assert.equal(cli("no valid code", "--registry", tmp).status, 2);
  assert.equal(cli("", "--demo", "--registry", tmp).status, 1);
  assert.equal(cli("", "--json", "--json").status, 1);
  assert.equal(cli("", "--bad").status, 1);
  const bad = cli("[" + hidden, "--json", "--registry", tmp);
  assert.equal(bad.status, 1);
  assert(![bad.stdout, bad.stderr].join("").includes(hidden));
  const simulated = cases[0].code;
  assert.equal(JSON.parse(cli(simulated, "--demo").stdout).results[0].status, "demo");
  assert.equal(JSON.parse(cli(simulated, "--registry", tmp).stdout).results[0].status, "unknown");
  save("targets.json", [734]);
  assert.equal(analyze(sample, { registry: tmp }).results[0].status, "other_version");
  save("targets.json", [733]);
  assert.equal(analyze(sample, { registry: tmp }).results[0].status, "other_build");
  save("731.json", { id: 731, book: { 731: book[731], 732: book[732] }, sha256: "b".repeat(64) });
  assert.equal(cli(sample, "--registry", tmp).status, 1);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(
  "通过。跨游戏及版本隔离、同版本重打包、同类合并、未知构建、批量输入、隐私与 " + cases.length + " 组回放。",
);
