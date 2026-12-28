"use strict";
const assert = require("node:assert/strict");
const { compact } = require("../scripts/compact.cjs");
const sdk = require("..");
const { run, book } = require("./replay.cjs");
const sample = JSON.stringify(book);
for (const { raw, code } of run()) {
  const reduced = compact(book, raw.release);
  assert.deepEqual(Object.keys(reduced), [String(raw.release)]);
  const e = reduced[raw.release];
  assert.deepEqual(Object.keys(e).sort(), ["actions", "presets", "profiles", "routes", "scenes"]);
  const inspect = (x) =>
    typeof x === "object" ? Object.values(x).forEach(inspect) : assert.equal(typeof x, "number");
  inspect(e);
  assert.equal(sdk.encode(raw, reduced), code);
  assert.ok(!JSON.stringify(reduced).includes(book[raw.release].game));
  assert.throws(() => sdk.validateBook(reduced));
}
const game = compact(book, 2364);
const m = sdk.create({ release: 2364, os: 2, ram: 1, hz: 60, book: game });
m.interval(128, { scene: 1, action: 1, profile: 1 }, { logic: 110 });
assert.equal(m.code(), "F1Q8G N8JT5 9X7JX");
assert.equal(sdk.decode(m.code(), book).points[0].scene, 1);
m.interval(20, { scene: 500 });
assert.equal(m.status, "incomplete");
game[2364].presets[0][0] = 999;
assert.equal(JSON.stringify(book), sample);
assert.throws(() => compact(book, 0));
assert.throws(() => compact(book, 1234));
console.log("Numeric game catalogs match all fixtures and exclude descriptive labels.");
