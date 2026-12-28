"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const read = resolve(__dirname, "../scripts/read.cjs");
const run = (input, ...opts) => spawnSync(process.execPath, [read, ...opts], { encoding: "utf8", input });
const code = "F1Q8G N8JT5 9X7JX",
  other = "F2WX2 Y75Y3 KP45C 0H9ZZ";
const label = "Do not write this comment back";
const input = [label + " " + code, code.toLowerCase(), other, "Missing: " + other.slice(0, -1)].join("\n");
const json = run(input, "--json");
assert.equal(json.status, 2);
const result = JSON.parse(json.stdout);
assert.equal(result.rows.length, 2);
assert.equal(result.repeat, 1);
assert.equal(result.errors.length, 1);
assert.equal(result.incidents, 3);
assert.equal(result.groups.length, 3);
assert.equal(result.rows[0].copies, 2);
assert.ok(!json.stdout.includes(label));
const plain = run(input);
assert.equal(plain.status, 2);
assert.ok(!plain.stdout.includes(label));
assert.ok(!plain.stderr.includes(label));
assert.ok(plain.stdout.includes("110 毫秒"));
const valid = run(other, "--json");
assert.equal(valid.status, 0);
assert.equal(valid.stderr, "");
assert.equal(JSON.parse(valid.stdout).rows[0].points[1].cost, 98);
assert.equal(run("nothing to decode").status, 2);
assert.equal(run("x".repeat(262145)).status, 1);
assert.equal(run("", "--help").status, 0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "frameslip-cli-"));
try {
  const file = path.join(dir, "isolated.json");
  fs.writeFileSync(file, "{}");
  const unknown = run(code, "--book", file, "--json");
  assert.equal(unknown.status, 0);
  const row = JSON.parse(unknown.stdout).rows[0];
  assert.equal(row.known, false);
  assert.equal(row.points[0].scene, null);
  assert.ok(!unknown.stdout.includes("起重台"));
  fs.writeFileSync(file, "[]");
  assert.equal(run(code, "--book", file).status, 1);
  assert.equal(run(code, "--book").status, 1);
  assert.equal(run(code, "--bogus").status, 1);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("CLI modes, error codes, isolated catalog and comment redaction passed.");
