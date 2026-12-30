"use strict";
const a = require("node:assert/strict"),
  C = require("../src/codec.js"),
  M = require("../src/sampler.js"),
  D = require("../src/report.js");
const { run, book } = require("./replay.cjs");
const all = run(),
  by = Object.fromEntries(all.map((r) => [r.id, r])),
  points = (id) => by[id].public.points,
  p = (id, i = 0) => points(id)[i];

const counters = {};
const sum = (k, n = 1) => (counters[k] = (counters[k] || 0) + n);
function eq(x, y, msg) {
  a.deepEqual(x, y, msg);
  sum("assertions");
}
for (const id of ["flat", "pause", "refresh", "afterPause", "variable", "cap30", "low", "pauseOnly"])
  eq(p(id).kind, "base", id);
eq(p("flat").seconds, 1);
eq(p("pauseOnly").fps, 0);
eq(p("cap30").fps, 30);
eq(p("low").rate, 0);
eq(p("refresh").rate, 6);
eq(p("afterPause").rate, 13);
for (const [id, part] of Object.entries({
  paint: 4,
  sim: 2,
  backdrop: 3,
  input: 1,
  outside: 15,
  partial: 15,
  context: 13,
})) {
  eq(p(id).part, part, id);
}
eq(p("sim").cost, 110);
eq(p("partial").cost, 20);
eq(p("high").share, 33);
eq(p("high").fps, 90);
eq(p("whereA").scene, 1);
eq(p("whereB").scene, 2);
eq(p("whereB").cost, 22);
eq(p("whereB").fps, 42);
eq(p("menu").scene, 1);
eq(p("menu").gap, 90);
eq(p("short").gap, 60);
eq(p("freeze").gap, 5500);
eq(p("late").gap, 190);
eq(p("longrun").fps, 25);
eq(p("longrun").share, 100);
eq(p("longrun").span, 3);
eq(points("longrun").length, 1);
eq(p("steady").kind, "slow");
eq(p("steady", 1).kind, "hitch");
eq(p("steady", 1).gap, 120);
eq(p("duel", 1).part, 2);
eq(p("duel", 1).cost, 98);
eq(p("duel", 1).action, 2);
eq(p("duel").part, 4);
eq(p("rhythm", 1).part, 1);
eq(p("crowded", 1).scene, 2);
eq(p("split", 1).profile, 2);
eq(p("split", 1).cost, 114);
eq(p("repeats").hits, 4);
eq(points("bothslow").length, 2);
eq(p("mixedSlow", 1).gap, 344);
eq(p("mixedSlow", 1).part, 1);
eq(p("repeat", 1).part, 4);
eq(p("triple", 1).part, 3);
eq(by.triple.local.spikes.length, 3);
eq(by.clip.local.clipped, true);
eq(p("clip").gap, 480);
eq(p("old").kind, "hitch");
eq(p("old").gap, 190);
eq(p("old").age, 120);
eq(by.old.local.selected[0].index, null);
eq(by.old.local.spikes.length, 0);
eq(C.decode("F2Q8G M9XG6 V1Q5Q 9Z5K1", book).points[0].cost, 110);
eq(by.duel.code, "F2WX2 Y75Y3 KP45C 0H9ZZ");
eq(by.sample.code, "F1Q8G N8JT5 9X7JX");
eq(p("fifty").scene, 2);
eq(p("fifty").fps, 50);
eq(p("fifty").kind, "slow");
eq(p("fifty").cost, 16);
eq(p("ninety").kind, "slow");
eq(p("ninety").fps, 90);
eq(p("mild90").kind, "slow");
eq(p("mild90").fps, 72);
for (const name of ["shiver", "sparse", "brief"]) eq(p(name).kind, "base", name);
eq(C.scan("first file flower film fps 60 FPS F1赛车 FLIGHT FINISH F5 看看", book).errors.length, 0);
const common = { release: 2364, ram: 1, os: 2, book, hz: 60 },
  ctx = { scene: 1, action: 1, profile: 1 };
const m = M.create(common);
m.begin(0, ctx);
m.cost(2, 110);
m.begin(128, { scene: 2, profile: 2 });
m.pause();
eq(C.decode(m.code(), book).points[0].scene, 1);
eq(C.decode(m.code(), book).points[0].profile, 1);
m.reset();
m.begin(0, ctx);
m.input(1, 74);
m.pause(91);
m.begin(90000, ctx);
m.begin(90017, ctx);
eq(m.summary().local.max, 91);
eq(C.decode(m.code(), book).points[0].part, 1);
m.reset();
m.begin(0, ctx);
m.cost(2, 90);
m.cost(4, 90);
m.begin(100, ctx);
m.pause();
eq(C.decode(m.code(), book).points[0].part, 15);
a.throws(() => M.create({ release: 0 }));
a.throws(() => m.interval(30, { scene: 889 }));
a.throws(() => C.encode({ ...by.duel.raw, release: 32768 }, book));
a.throws(() =>
  C.validateBook({
    1: {
      ...book[2364],
      routes: [
        [1, 0],
        [1, 0],
      ],
    },
  }),
);
a.throws(() => C.validateBook({ 1: { ...book[2364], presets: [[700, 0, 1, 6]] } }));
a.throws(() => C.scan("x".repeat(262145), book));
a.throws(() => C.scan(Array(1001).fill(by.sample.code).join("\n"), book));

const unknown = C.decode(by.duel.code);
eq(unknown.known, false);
eq(unknown.points[0].scene, null);
eq(unknown.points[1].cost, 98);
const letters = "0123456789BCDFGHJKMNPQRSTVWXYZ";
function shape(code) {
  a.match(code, /^F[1-8][0-9BCDFGHJKMNPQRSTVWXYZ]{3}(?: [0-9BCDFGHJKMNPQRSTVWXYZ]{5}){2,5}$/);
  a.doesNotMatch(code, /[A-Z]{3}|[0-9]{4}|[AEIOUL]/);
  for (const group of code.split(" ")) {
    a.match(group, /[0-9]/);
    a.match(group, /[A-Z]/);
  }
  sum("formatChecked");
}
function forms(s) {
  return [
    s,
    s.replaceAll(" ", "-"),
    s.replaceAll(" ", "—"),
    s.replaceAll(" ", ""),
    s.toLowerCase(),
    s.replace(/[A-Z0-9]/g, (x) => String.fromCharCode(x.charCodeAt(0) + 65248)),
    s.replaceAll(" ", "\n"),
    s.split("").join("\u200b"),
    "这个地方卡了！" + s + "😅",
    "好卡 " + s + " haha",
    s.replace(/1/g, "I").replace(/0/g, "O"),
  ];
}
let collisions = 0;
for (const r of all) {
  const s = r.code;
  shape(s);
  for (const form of forms(s)) {
    const result = C.scan(form, book);
    eq(
      result.rows.map((v) => v.code),
      [s],
      form,
    );
    eq(result.errors.length, 0);
    sum("normalizedForms");
  }
  for (let k = 0; k < s.length; k++)
    if (s[k] !== " ") {
      const missing = s.slice(0, k) + s.slice(k + 1);
      a.throws(() => C.decode(missing, book));
      sum("deletions");
      for (const ch of letters)
        if (ch !== s[k]) {
          try {
            C.decode(s.slice(0, k) + ch + s.slice(k + 1), book);
            collisions++;
          } catch {}
          sum("substitutions");
        }
    }
  for (let k = 1; k < s.length; k++)
    for (const next of all.slice(0, 4)) {
      const result = C.scan(s.slice(0, k) + "\n" + next.code, book);
      eq(
        result.rows.map((v) => v.code),
        [next.code],
        r.id + " 残缺口令后找回完整口令",
      );
      sum("recoveredAfterTruncation");
    }
}
eq(collisions, 0);
counters.undetectedSubstitutions = collisions;
let rand = 0x4f2026;
const random = (n) => {
  rand = (Math.imul(rand, 1664525) + 1013904223) >>> 0;
  return Math.floor((n * rand) / 4294967296);
};
const batches = [],
  types = new Set();
for (let i = 0; i < 10000; i++) {
  const preset = random(2),
    release = preset ? 2364 : 1 + random(32767);
  const gen = () => {
    const slow = random(3) === 1,
      part = 1 + random(15),
      h = 1 + random(700);
    const q = {
      scene: preset ? 1 + random(3) : random(1024),
      action: preset ? 0 : random(8),
      profile: preset ? 1 : random(16),
      rate: preset ? 6 : 1 + random(15),
      part,
      cost: random(h),
    };
    return slow
      ? { ...q, kind: "slow", fps: 1 + random(240), span: 1 + random(120), share: 10 + random(91) }
      : {
          ...q,
          kind: "hitch",
          gap: h,
          age: preset ? random(7) : random(180),
          hits: preset ? 1 : 1 + random(25),
        };
  };
  const points =
    i % 9 === 0
      ? [
          {
            kind: "base",
            scene: random(1024),
            profile: random(16),
            rate: random(16),
            fps: 1 + random(250),
            seconds: 3,
          },
        ]
      : Array.from({ length: 1 + random(2) }, gen);
  const o = { release, os: random(8), ram: random(4), points };
  const s = C.encode(o, book),
    d = C.decode(s, book);
  shape(s);
  eq([d.os, d.ram, d.release, d.points.length], [o.os, o.ram, o.release, o.points.length]);
  types.add(d.type);
  for (let j = 0; j < points.length; j++) {
    const x = points[j],
      y = d.points[j];
    for (let key of ["scene", "action", "rate", "profile", "kind", "part"]) eq(y[key], x[key], key);
    if (x.kind !== "base") {
      for (const [name, table] of x.kind === "hitch"
        ? [
            ["gap", C.gaps],
            ["cost", C.costs],
          ]
        : [
            ["cost", C.costs],
            ["span", C.spans],
            ["share", C.shares],
          ]) {
        a.ok(
          y[name] <= x[name] && (C.bound(table, y[name]) === null || C.bound(table, y[name]) > x[name]),
          name,
        );
      }
    }
  }
  if (i < 1000) batches.push(s);
  sum("randomRoundtrips");
}
eq(types.size, 4);
const many = D.analyze(batches.join("\n"), book);
eq(many.rows.length + many.repeat, 1000);
eq(many.errors.length, 0);
const dup = D.analyze(
  "有人说 " +
    by.duel.code +
    "\n" +
    by.duel.code.toLowerCase() +
    "\n" +
    by.sample.code +
    "\n" +
    by.rhythm.code.slice(0, -2),
  book,
);
eq([dup.rows.length, dup.repeat, dup.errors.length], [2, 1, 1]);
a.ok(!D.plain(dup).includes("有人说"));
const previous = all.slice(-23),
  stats = (arr) => ({
    n: arr.length,
    sum: arr.reduce((a, b) => a + b),
    mean: +(arr.reduce((a, b) => a + b) / arr.length).toFixed(2),
    histogram: arr.reduce((o, v) => ((o[v] = (o[v] || 0) + 1), o), {}),
  });
const result = {
  when: new Date().toISOString(),
  node: process.version,
  counters,
  bulk: { parsed: many.rows.length, repeats: many.repeat, damaged: many.errors.length },
  sizes: {
    prior23: stats(previous.map((t) => t.code.length)),
    prior23NoDictionaryCompression: stats(previous.map((t) => C.encode(t.raw, book, { full: true }).length)),
    all: stats(all.map((x) => x.code.length)),
  },
  examples: all.slice(0, 4).map((o) => [o.id, o.code]),
};
console.log(JSON.stringify(result, null, 2));
