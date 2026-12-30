"use strict";
const assert = require("node:assert/strict");
const sdk = require("..");
const book = require("../examples/catalog.json");
const { triage } = require("../src/triage.cjs");
const evidence = (report) =>
  triage(report.code, { book, demo: true }).results[0].issues.flatMap((issue) => issue.samples);
const cfg = { release: 2364, hz: 60, book, document: null };
const ctx = (scene, extra = {}) => ({ scene, action: 1, profile: 1, ...extra });
const A = ctx(1),
  B = ctx(2),
  C = ctx(3),
  M = ctx(4, { menu: true });
const quiet = (meter, n = 140, c = C) => {
  const w = { logic: 3, draw: 4 };
  for (let i = 0; i < n; i++) meter.interval(1000 / 60, c, w);
};
const slow = (meter, c, gap, n, costs) => {
  for (let i = 0; i < n; i++) meter.interval(gap, c, costs);
};
function checked(m) {
  const s = m.snapshot(),
    decoded = sdk.decode(s.code, book);
  assert([17, 23, 29, 35].includes(s.code.length));
  assert(/^F[1-8][0-9A-Z]{3}( [0-9A-Z]{5}){2,5}$/.test(s.code));
  assert.equal(s.code, sdk.encode(s.raw, book));
  assert.equal(s.code, m.code());
  assert.equal(s.raw.points.length, decoded.points.length);
  assert(s.raw.points.length <= 2);
  for (const [i, p] of decoded.points.entries()) {
    const original = s.raw.points[i];
    for (const k of ["scene", "action", "kind", "rate", "profile", "part"]) assert.equal(p[k], original[k]);
    if (p.kind === "hitch" && p.recent) assert(original.age < 5);
    if (p.kind === "hitch" && p.age != null) assert(p.age <= original.age);
  }
  return s;
}
const m = sdk.create(cfg);
const legacy = sdk.create({ ...cfg, sessionHighlights: false });
assert.equal(m.bytes - legacy.bytes, 960);
for (const meter of [m, legacy]) {
  quiet(meter, 60);
  meter.interval(275, A, { logic: 54 });
  meter.pause();
  slow(meter, ctx(2, { profile: 2 }), 50, 60, { draw: 40 });
  const current = checked(meter);
  assert.equal(current.raw.points.length, 2);
  assert(current.local.selected.every((p) => p.local && Number.isInteger(p.index)));
  quiet(meter, 60 * 60 * 2 * 60);
}
const twoHours = checked(m);
assert.equal(twoHours.code.length, 35);
assert.equal(twoHours.local.frames, 10800);
assert.equal(twoHours.local.max, 16.67);
assert.equal(twoHours.local.runs.length + twoHours.local.spikes.length, 0);
assert.equal(twoHours.local.session.frames, m.sequence);
assert(twoHours.local.session.activeMs >= 7200000);
assert.equal(twoHours.local.session.spikes.length, 1);
assert.equal(twoHours.local.session.runs.length, 1);
assert.deepEqual(
  twoHours.raw.points.map((p) => [p.kind, p.scene, p.part, p.cost]),
  [
    ["slow", 2, 4, 40],
    ["hitch", 1, 15, 54],
  ],
);
assert.equal(twoHours.raw.points[0].fps, 20);
assert.equal(twoHours.raw.points[0].span, 3);
assert.equal(twoHours.raw.points[1].gap, 275);
assert(twoHours.raw.points[1].age >= 7200);
assert.equal(sdk.decode(twoHours.code, book).points[1].age, 120);
const early = evidence(twoHours);
assert.deepEqual(early.find((s) => s.gapMs).ageSeconds, [120, null]);
assert.equal(early.find((s) => s.spanSeconds).ageSeconds, undefined);
assert(twoHours.local.selected.every((p) => p.archived && p.index === null && p.local === null));
assert.equal(checked(legacy).raw.points[0].kind, "base");
assert.equal(legacy.snapshot().local.session, null);
const saved = m.snapshot();
saved.local.session.spikes[0].costs.fill(0);
saved.local.session.runs[0].means.fill(0);
assert.deepEqual(m.snapshot(), twoHours);
m.pause();
assert.deepEqual(m.snapshot(), twoHours);
m.reset();
assert.throws(() => m.code());
quiet(m);
assert.equal(checked(m).raw.points[0].kind, "base");
assert.equal(m.snapshot().local.session.spikes.length, 0);
m.dispose();
assert.throws(() => m.snapshot());

const small = (opt = {}) => sdk.create({ ...cfg, capacity: 128, ...opt });
const many = small();
for (const [j, gap] of [100, 410, 120, 330, 160, 280].entries()) {
  many.interval(gap, ctx((j % 3) + 1), { logic: gap - 3 });
  many.pause();
}
for (const [j, gap] of [25, 80, 30, 60, 40, 50].entries()) {
  slow(many, ctx((j % 3) + 1), gap, Math.ceil(3100 / gap), { draw: gap - 1 });
  many.pause();
}
quiet(many);
const six = checked(many);
assert.deepEqual(
  six.local.session.spikes.map((p) => p.gap),
  [410, 330, 280],
);
assert.deepEqual(
  six.local.session.runs.map((p) => p.peak),
  [80, 60, 50],
);
assert.equal(six.raw.points[0].fps, 12.5);
assert.equal(six.raw.points[1].gap, 410);
assert.equal(six.local.session.runs[0].means[3], 79);
// A new, distinct symptom must still reach the player code.
many.interval(140, B, { input: 130 });
assert(checked(many).raw.points.some((p) => p.part === 1 && p.scene === 2));
slow(many, C, 40, 18, { logic: 33 });
const joined = checked(many).local.selected;
assert(joined.some((p) => p.archived) && joined.some((p) => !p.archived));

const mixed = small();
slow(mixed, A, 40, 12, { logic: 27 });
mixed.interval(270, { ...A, action: 2 }, { input: 240 });
slow(mixed, A, 40, 44, { logic: 27 });
const withPeak = checked(mixed);
assert.equal(withPeak.local.session.runs.length, 1);
assert.equal(withPeak.local.session.spikes.length, 1);
assert.deepEqual(
  withPeak.raw.points.map((p) => [p.part, p.action]),
  [
    [2, 1],
    [1, 2],
  ],
);
quiet(mixed);
const peakOld = checked(mixed);
assert.deepEqual(
  peakOld.raw.points.map((p) => [p.part, p.action, p.cost]),
  [
    [2, 1, 27],
    [1, 2, 240],
  ],
);
assert.equal(peakOld.raw.points[0].fps, withPeak.raw.points[0].fps);
assert.equal(peakOld.code.length, 29);
assert.equal(sdk.decode(peakOld.code, book).points[1].age, null);
assert.equal(evidence(peakOld).find((s) => s.gapMs).ageSeconds, null);

// The last few frames of a run alone would be misclassified as single hitches.
const crossing = small();
slow(crossing, B, 50, 50, { draw: 40 });
const uncut = checked(crossing);
for (const n of [100, 26, 1, 1]) {
  quiet(crossing, n);
  const report = checked(crossing);
  assert.deepEqual(report.raw.points, uncut.raw.points);
  assert.equal(report.local.selected[0].index, null);
  assert.equal(report.local.frames, 128);
}
const ongoing = small();
slow(ongoing, A, 50, 160, { draw: 40 });
assert.equal(checked(ongoing).raw.points[0].span, 8);
ongoing.interval(250, { ...A, action: 2 }, { input: 234 });
slow(ongoing, A, 50, 3, { draw: 40 });
quiet(ongoing, 124, A);
const tailPeak = checked(ongoing);
assert.deepEqual(
  tailPeak.raw.points.map((p) => p.part),
  [4, 1],
);
assert(tailPeak.local.selected[0].archived);
assert.equal(tailPeak.local.selected[1].index, 0);

// Only the most severe unconfirmed interruption gets long-term storage.
const interrupted = small();
for (const gap of [6000, 7000, 5500]) interrupted.interval(gap, A);
interrupted.interval(130, B);
interrupted.pause();
interrupted.interval(210, C);
quiet(interrupted);
assert.deepEqual(
  checked(interrupted).local.session.spikes.map((p) => p.gap),
  [7000, 210, 130],
);
const hidden = small();
hidden.begin(0, A);
hidden.begin(17, A);
hidden.pause();
hidden.begin(1000000, A);
hidden.begin(1000017, A);
assert.equal(checked(hidden).local.session.spikes.length, 0);
hidden.pause(1000317);
quiet(hidden);
assert.equal(checked(hidden).raw.points[0].gap, 300);
const contextLoss = small();
contextLoss.interval(50, ctx(1, { lost: true }));
quiet(contextLoss);
assert.equal(checked(contextLoss).raw.points[0].part, 13);

const stale = small({ hz: 0 });
slow(stale, A, 40, 50, { logic: 34 });
stale.interval(200, B);
stale.pause();
quiet(stale);
assert.equal(checked(stale).local.session.runs.length, 0);
assert.equal(stale.snapshot().raw.points[0].rate, 0);
const minor = small();
minor.interval(70, A);
quiet(minor);
assert.equal(checked(minor).raw.points[0].kind, "base");
const sustained = small();
slow(sustained, A, 120, 60, { draw: 82 });
quiet(sustained);
assert.equal(checked(sustained).local.session.spikes.length, 0);
assert.equal(sustained.snapshot().raw.points[0].kind, "slow");
const mild = small();
slow(mild, A, 20, 90, { logic: 16 });
quiet(mild);
assert.equal(checked(mild).raw.points[0].fps, 50);
for (const change of ["pause", "scene", "profile", "target"]) {
  const split = small();
  slow(split, A, 40, 10);
  if (change === "pause") split.pause();
  const c =
    change === "scene"
      ? B
      : change === "profile"
        ? ctx(1, { profile: 2 })
        : change === "target"
          ? ctx(1, { hz: 90 })
          : A;
  slow(split, c, 40, 10);
  quiet(split);
  assert.equal(checked(split).local.session.runs.length, 0, change);
}
const menu = small();
menu.interval(700, M);
quiet(menu);
menu.interval(120, A);
assert.equal(checked(menu).raw.points[0].scene, 1);
slow(menu, B, 32, 65, { logic: 25 });
for (const gap of [500, 600, 800, 900]) {
  menu.pause();
  menu.interval(gap, M);
  menu.pause();
  slow(menu, M, 80, 40);
}
quiet(menu);
assert.deepEqual(
  checked(menu).raw.points.map((p) => p.scene),
  [2, 1],
);

// A host with its own ring can feed highlights continuously and replay the suffix later.
const source = sdk.createSession(cfg);
assert.equal(source.bytes, 1088);
const feed = (s) => {
  s.interval(412, A, { draw: 398 });
  s.pause();
  slow(s, B, 40, 60, { logic: 31 });
  s.pause();
  quiet(s, 3600);
};
const reference = sdk.create({ ...cfg, historyMs: 60000, capacity: 8192 });
feed(reference);
feed(source);
for (let j = 0; j < 3; j++) {
  const replay = sdk.create({ ...cfg, sessionSource: source, historyMs: 60000, capacity: 3600 });
  quiet(replay, 3600);
  assert.equal(checked(replay).code, checked(reference).code);
  assert.deepEqual(replay.snapshot().local.session, reference.snapshot().local.session);
  replay.dispose();
}
assert.equal(source.sequence, 3661);
const different = small({ sessionSource: source });
different.interval(11, B);
assert.throws(() => different.code(), /末帧/);
for (const changed of [{ action: 2 }, { lost: true }, { profile: 2 }, { menu: true }]) {
  const wrongOwner = small({ sessionSource: source });
  quiet(wrongOwner, 1, { ...C, ...changed });
  assert.throws(() => wrongOwner.code(), /末帧/);
}
assert.throws(() => small({ sessionSource: source, release: 11372 }));
assert.throws(() => small({ sessionSource: {} }));
assert.throws(() => small({ sessionSource: source, sessionHighlights: false }));
const changed = small({ sessionSource: source });
quiet(changed);
quiet(source, 1);
assert.throws(() => changed.snapshot(), /变化/);
const cleared = small({ sessionSource: source });
quiet(cleared);
source.reset();
assert.throws(() => cleared.snapshot(), /变化/);
assert.equal(source.sequence, 0);
assert.equal(source.activeMs, 0);
quiet(source);
const fresh = small({ sessionSource: source });
quiet(fresh);
assert.equal(checked(fresh).raw.points[0].kind, "base");

// A host may discard every frame from which the target was first learned.
// Preserve the original estimate for a retained run or hitch on suffix replay.
function replayInferred({ hz, gap, count, capacity = 32768, afterPause = false, recovery = 0 }) {
  const setup = { ...cfg, hz: 0, capacity };
  const tracker = sdk.createSession(setup);
  const direct = sdk.create(setup);
  const costs = { draw: gap * 0.7 };
  for (const meter of [direct, tracker]) {
    slow(meter, C, 1000 / hz, 90);
    if (afterPause) meter.pause();
    slow(meter, A, gap, count, costs);
    quiet(meter, recovery, B);
  }
  const live = checked(direct);
  const view = sdk.create({ ...setup, sessionSource: tracker });
  const n = live.local.frames;
  const lead = Math.max(0, n - count - recovery);
  slow(view, C, 1000 / hz, lead);
  if (afterPause) view.pause();
  slow(view, A, gap, n - lead - recovery, costs);
  quiet(view, recovery, B);
  const result = checked(view);
  assert.equal(result.code, live.code);
  assert.deepEqual(result.local.session, live.local.session);
  assert.deepEqual(view.snapshot(), result);
  view.dispose();
  direct.dispose();
  return result;
}
for (const [hz, gap, count, rate] of [
  [60, 50, 3600, 13],
  [60, 40, 4499, 13],
  [90, 25, 7200, 14],
  [120, 27, 6666, 15],
  [120, 1000 / 60, 10800, 15],
]) {
  const result = replayInferred({ hz, gap, count });
  assert.equal(result.raw.points[0].kind, "slow");
  assert.equal(result.raw.points[0].rate, rate);
  assert.equal(result.local.selected[0].index, result.local.frames - count);
  assert.equal(result.local.runs[0].slowN, count);
}
const firstHitch = replayInferred({ hz: 60, gap: 275, count: 1, capacity: 128, recovery: 127 });
assert.equal(firstHitch.raw.points[0].rate, 13);
assert.equal(firstHitch.local.selected[0].index, 0);
const shortTail = replayInferred({ hz: 120, gap: 1000 / 90, count: 129, capacity: 128 });
assert.equal(shortTail.raw.points[0].kind, "base");
assert.equal(shortTail.raw.points[0].rate, 15);
assert.equal(shortTail.local.known, 128);
const noHistory = replayInferred({ hz: 60, gap: 40, count: 4500, afterPause: true });
assert.equal(noHistory.raw.points[0].kind, "base");
assert.equal(noHistory.raw.points[0].rate, 0);

// Do not carry a recovered target over a host boundary or override a fixed rate.
const inferred = sdk.createSession({ ...cfg, hz: 0 });
quiet(inferred, 90);
slow(inferred, A, 25, 128);
for (const change of ["fixed", "pause", "scene", "duration"]) {
  const view = small({ hz: 0, sessionSource: inferred });
  slow(
    view,
    change === "scene" ? B : change === "fixed" ? { ...A, hz: 30 } : A,
    change === "duration" ? 23 : 25,
    64,
  );
  if (change === "pause") view.pause();
  slow(view, A, 25, 64);
  const snapshot = checked(view);
  assert.equal(snapshot.raw.points[0].kind, "base", change);
  assert.equal(snapshot.local.known, change === "fixed" ? 64 : 0, change);
  view.dispose();
}
console.log(
  "Session highlights passed: two hours, 3 + 3, rollover, reset, pause, attribution and independent replay.",
);
