"use strict";
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  a = require("node:assert/strict");
const reg = require("../scripts/register.cjs"),
  C = require("../src/codec.js"),
  sdk = require("../dist/game-lag-code.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "frame-check-"));
try {
  const file = path.join(tmp, "stage.html"),
    dir = path.join(tmp, "check");
  const entry = {
    ...require("../examples/catalog.json")[2364],
    game: "本地核验",
    demo: false,
    channel: "离线测试",
    version: "2.0.1",
    artifact: "local-v1",
  };
  const book = { 671: entry };
  fs.writeFileSync(file, '<html lang="zh">离线测试 2.0.1</html>');
  const meter = sdk.create({ book, release: 671, hz: 60, os: 1, ram: 1 }),
    context = { scene: 1, action: 1, profile: 1 };
  meter.interval(123, context, { logic: 101 });
  const code = meter.code();
  const probe = {
    game: entry.game,
    rootVersion: "2.0.1",
    runtimeVersion: "2.0.1",
    artifact: entry.artifact,
    channel: entry.channel,
    sha256: reg.sha(file),
    code,
    expected: { scene: 1, action: 1, profile: 1, rate: 6, part: 2 },
  };
  const result = reg.register(dir, book, probe, file);
  a.equal(result, reg.register(dir, book, probe, file));
  a.deepEqual(reg.merge(dir), book);
  a.throws(() => reg.register(dir, book, { ...probe, game: "另一游戏" }, file), /游戏/);
  a.throws(() => reg.register(dir, book, { ...probe, runtimeVersion: "2.0.0" }, file), /版本/);
  a.throws(() => reg.register(dir, book, { ...probe, channel: "另一个" }, file), /渠道/);
  a.throws(() => reg.register(dir, book, { ...probe, code: "F1Q8G N8JT5 9X7JX" }, file), /构建号/);
  a.throws(
    () => reg.register(dir, { 671: { ...entry, profiles: { 0: "未标记", 1: "另一档" } } }, probe, file),
    /已绑定/,
  );
  a.throws(() => reg.register(dir, { 2364: entry }, probe, file), /演示/);
  a.throws(
    () => reg.register(dir, book, { ...probe, expected: { ...probe.expected, scene: 3 } }, file),
    /约定字段/,
  );
  fs.appendFileSync(file, "changed");
  a.throws(() => reg.register(dir, book, probe, file), /产物/);
  a.throws(() => reg.register(dir, book, { ...probe, sha256: reg.sha(file) }, file), /已绑定/);
  a.equal(C.decode(code, reg.merge(dir)).points[0].cost, 100);
  const before = meter.code();
  a.equal(meter.observe("url", "ignored"), false);
  a.equal(meter.observe("networkRttMs", "40"), false);
  a.equal(meter.observe("systemHeat", 5), false);
  a.equal(meter.observe("gpuMs", 11, 99), false);
  for (let i = 0; i < 160; i++) meter.observe("networkRttMs", i + 40);
  a.equal(meter.observe("gpuMs", 19.5, 1), true);
  const local = meter.snapshot().local;
  a.equal(local.observations.length, 128);
  a.equal(local.observations.at(-1).index, 0);
  a.equal(local.observations.at(-2).index, null);
  a.equal(meter.code(), before);
  const store = [];
  (async () => {
    a.equal((await meter.copy({ writeText: (t) => store.push(t) })).copied, true);
    a.deepEqual(store, [code]);
    const field = {
      select() {
        this.selected = true;
      },
    };
    a.equal(
      (
        await meter.copy({
          field,
          writeText: async () => {
            throw Error("拒绝");
          },
        })
      ).copied,
      false,
    );
    a.equal(field.value, code);
    a.equal(field.selected, true);
    meter.interval(60, { scene: 97 });
    a.equal(meter.status, "incomplete");
    a.throws(() => meter.code());
    meter.reset();
    a.equal(meter.status, "ok");
    meter.dispose();
    a.throws(() => meter.code());
    console.log("通过。版本、渠道、编号、指纹、字段与不可覆盖检查，含复制回退和无效接入。");
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
} finally {
  fs.rmSync(tmp, { force: true, recursive: true });
}
