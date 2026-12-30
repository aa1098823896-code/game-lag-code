"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { resolve } = require("node:path");
const sdk = require("..");
const codec = require("../src/codec.js");
const catalog = require("../examples/catalog.json");
const { run } = require("./replay.cjs");
const config = { book: catalog, release: 2364, hz: 60, os: 2, ram: 1 };
const scene = { scene: 1, action: 1, profile: 1 };
const ref = "F1Q8G N8JT5 9X7JX";
function harness() {
  const handlers = new Map();
  return {
    addEventListener(key, handler) {
      assert.ok(!handlers.has(key));
      handlers.set(key, handler);
    },
    removeEventListener(key, handler) {
      assert.equal(handlers.get(key), handler);
      handlers.delete(key);
    },
    emit(key) {
      assert.ok(handlers.has(key));
      handlers.get(key)();
    },
    get size() {
      return handlers.size;
    },
  };
}
async function main() {
  // The browser artifact must also work in a headless JS host with no window or network.
  const isolated = vm.createContext({});
  vm.runInContext(fs.readFileSync(resolve(__dirname, "../dist/game-lag-code.js"), "utf8"), isolated);
  assert.deepEqual(Object.keys(isolated).sort(), ["FrameSlip", "GameLagCode"]);
  assert.equal(isolated.FrameSlip, isolated.GameLagCode);
  assert.equal(require("../dist/frameslip.js").encode(run()[0].raw, catalog), run()[0].code);
  for (const vector of require("./vectors.json")) {
    assert.equal(sdk.encode(vector.raw, catalog, { full: !!vector.full }), vector.code, vector.id);
    assert.equal(sdk.decode(vector.code, catalog).release, vector.raw.release, vector.id);
  }
  for (const { code, raw } of run()) {
    assert.equal(isolated.GameLagCode.encode(raw, catalog), code);
    assert.deepEqual(
      JSON.parse(JSON.stringify(isolated.GameLagCode.decode(code, catalog))),
      codec.decode(code, catalog),
    );
    assert.equal(sdk.encode(raw, catalog), code);
  }
  assert.equal(sdk.version, require("../package.json").version);
  assert.deepEqual([undefined, 0, 2, 4, 4.5, 8, 16].map(sdk.memoryGroup), [0, 0, 1, 1, 2, 2, 3]);
  assert.deepEqual(
    [0, 24, 30, 40, 45, 50, 60, 72, 90, 120, 144, 165, 240].map(sdk.rate),
    Array.from({ length: 13 }, (_, i) => i),
  );
  const win = harness(),
    doc = Object.assign(harness(), { hidden: false, defaultView: win });
  const m = sdk.create({ ...config, document: doc });
  assert.throws(() => m.code());
  await assert.rejects(m.copy());
  assert.throws(() => sdk.validateBook({ 1: null }));
  assert.throws(() => sdk.validateBook({ 1: { ...catalog[2364], demo: "false" } }));
  assert.ok(Object.isFrozen(sdk.fields) && Object.isFrozen(sdk.hz));
  m.begin(0, scene);
  m.cost("logic", 110);
  m.begin(128, { scene: 2 });
  assert.equal(m.sequence, 1);
  doc.hidden = true;
  doc.emit("visibilitychange");
  m.begin(5000, scene);
  m.interval(22000, scene, { logic: 22000 });
  assert.equal(m.observe("gpuMs", 2), false);
  doc.hidden = false;
  doc.emit("visibilitychange");
  m.begin(31001, scene);
  m.begin(31018, scene);
  assert.equal(m.sequence, 2);
  win.emit("pagehide");
  win.emit("pageshow");
  doc.emit("freeze");
  doc.emit("resume");
  m.begin(75000, scene);
  m.begin(75016, scene);
  assert.equal(m.snapshot().local.max, 128);
  assert.equal(m.code(), ref);
  m.pause();
  m.reset();
  assert.throws(() => m.code());
  m.interval(128, scene, { logic: 110 });
  assert.equal(m.code(), ref);
  assert.ok(m.observe("gpuMs", 10, m.sequence));
  assert.equal(m.observe("sceneName", 2), false);
  assert.equal(m.observe("inputToSubmitMs", -1), false);
  assert.equal(m.observe("memoryMiB", Infinity), false);
  assert.equal(m.observe("__proto__", 1), false);
  assert.equal(m.snapshot().local.observations[0].index, 0);
  assert.equal(m.code(), ref);
  m.dispose();
  m.dispose();
  assert.equal(win.size + doc.size, 0);
  assert.equal(m.sequence, 0);
  assert.throws(() => m.snapshot());
  const strict = sdk.create(config);
  strict.interval(15, { scene: 12 });
  assert.equal(strict.status, "incomplete");
  assert.throws(() => strict.code());
  strict.reset();
  strict.interval(128, scene, { logic: 110 });
  assert.equal(strict.code(), ref);
  const noBook = sdk.create({ release: 2364, hz: 60, strict: false });
  noBook.interval(128, scene, { logic: 110 });
  const direct = sdk.decode(noBook.code());
  assert.equal(direct.known, false);
  assert.equal(direct.points[0].scene, 1);
  const unlinked = sdk.decode(ref);
  assert.equal(unlinked.points[0].scene, null);
  assert.equal(unlinked.points[0].preset, 4);
  assert.equal(unlinked.points[0].cost, 110);
  const raw = strict.snapshot().raw;
  assert.equal(sdk.decode(sdk.encode(raw, catalog, { full: true })).points[0].scene, 1);
  const written = [];
  await sdk.copyCode(ref.toLowerCase().replaceAll(" ", "-"), { writeText: (s) => written.push(s) });
  await assert.rejects(sdk.copyCode(ref + " ab", { writeText: (s) => written.push(s) }));
  assert.deepEqual(written, [ref]);
  const result = await sdk.copyCode(ref, {
    writeText: () => {
      throw Error("Clipboard unavailable");
    },
  });
  assert.deepEqual(result, { copied: false, code: ref });
  // A hidden interval, a reset, or a buffered wrap must never join unrelated runs.
  const small = sdk.create({ ...config, capacity: 128 });
  small.interval(750, scene, { draw: 740 });
  for (let i = 0; i < 134; i++) small.interval(1000 / 60, scene);
  assert.equal(small.snapshot().local.clipped, true);
  assert.equal(small.snapshot().local.frames, 128);
  assert.equal(small.snapshot().raw.points[0].gap, 750);
  assert.equal(small.snapshot().local.selected[0].archived, true);
  const short = sdk.create({ ...config, historyMs: 1000 });
  short.interval(850, scene, { draw: 840 });
  for (let i = 0; i < 60; i++) short.interval(1000 / 60, scene);
  assert.equal(short.snapshot().local.frames, 60);
  assert.equal(short.snapshot().local.clipped, false);
  assert.equal(short.snapshot().raw.points[0].gap, 850);
  assert.equal(short.snapshot().local.selected[0].archived, true);
  const missing = sdk.create({ release: 2364, book: catalog });
  for (let i = 0; i < 90; i++) missing.interval(40, scene);
  assert.equal(missing.snapshot().raw.points[0].rate, 0);
  assert.equal(missing.snapshot().raw.points[0].kind, "base");
  const strictOptions = { ...config, strict: true };
  assert.throws(() => sdk.create({ ...strictOptions, capacity: 20 }));
  assert.throws(() => sdk.create({ ...strictOptions, historyMs: 900000 }));
  assert.throws(() => sdk.create({ ...strictOptions, release: 0 }));
  assert.throws(() => sdk.create({ ...strictOptions, book: null }));
  console.log("Runtime, lifecycle, copy fallback, bounded history and browser bundle passed.");
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
