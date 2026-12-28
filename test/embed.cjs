"use strict";
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const assert = require("node:assert/strict");
const { embed } = require("../scripts/embed.cjs");
const { reader } = require("../scripts/build.cjs");
const demo = require("../examples/catalog.json");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "frameslip-embed-"));
try {
  const file = path.join(dir, "test.json"),
    target = path.join(dir, "reader.html");
  const fake = { ...demo[2364], game: "Custom <script> case </script>", demo: false };
  fs.writeFileSync(file, JSON.stringify({ 8765: fake }));
  assert.equal(embed(file, target), 1);
  const data = fs.readFileSync(target, "utf8");
  assert.ok(data.includes("Custom \\u003cscript> case \\u003c/script>"));
  assert.ok(!data.includes(fake.game));
  assert.ok(data.includes("内部词典"));
  assert.ok(!reader().includes("Custom "));
  assert.throws(() => embed(file, target), /EEXIST/);
  assert.throws(() => embed(file, path.resolve(__dirname, "../dist/reader.html")), /local/);
  assert.throws(() => reader({ 2364: fake }), /冲突/);
  assert.throws(() => reader({ 8765: { ...fake, routes: [[-1, 1]] } }));
  assert.equal(fs.readFileSync(path.resolve(__dirname, "../dist/reader.html"), "utf8"), reader());
} finally {
  fs.rmSync(dir, { force: true, recursive: true });
}
console.log("Private readers stay separate. Build collisions and overwrites were rejected.");
