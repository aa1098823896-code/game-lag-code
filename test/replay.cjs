"use strict";
const C = require("../src/codec.js"),
  M = require("../src/sampler.js"),
  book = C.validateBook(require("../examples/catalog.json"));
const base = require("./scenarios.json");
const F = 1000 / 60;
const frame = (count, gap = F, where = "A", props = {}) => ({ count, gap, where, ...props });
const normal = (where, count = 90, props = {}) => frame(count, F, where, props);
const hitch = (gap, where, props = {}) => frame(1, gap, where, props);
const examples = [
  {
    id: "duel",
    label: "港湾演习 · 开闸与发射时卡顿",
    release: 11372,
    os: 1,
    ram: 2,
    ops: [
      normal("A"),
      hitch(143, "A", { action: 1, draw: 129 }),
      normal("A"),
      normal("B"),
      hitch(114, "B", { action: 2, sim: 98 }),
      normal("B"),
    ],
  },
  {
    id: "rhythm",
    label: "合奏厅 · 敲击与背景更新",
    release: 18977,
    os: 2,
    ram: 0,
    ops: [
      normal("A"),
      hitch(180, "A", { input: 163, action: 1 }),
      normal("A"),
      hitch(186, "A", { bg: 185 }),
      normal("A"),
    ],
  },
  {
    id: "split",
    label: "海岸步道持续掉帧，降档后发射信号弹时突停",
    release: 11372,
    os: 1,
    ram: 1,
    ops: [
      normal("E"),
      frame(75, 40, "E", { draw: 28 }),
      normal("E"),
      normal("B", 60, { profile: 2 }),
      hitch(147, "B", { action: 6, fx: 114, profile: 2 }),
      normal("B", 90, { profile: 2 }),
    ],
  },
  {
    id: "sample",
    label: "示范反馈口令 · 触发机关卡顿",
    os: 2,
    ram: 1,
    ops: [normal("A"), hitch(128, "A", { action: 1, sim: 110 }), normal("A", 133)],
  },
  {
    id: "drawUnknown",
    label: "前台卡住，只有少量绘制耗时",
    release: 11372,
    os: 4,
    ram: 3,
    ops: [normal("B"), hitch(260, "B", { draw: 18, action: 2 }), normal("B")],
  },
  {
    id: "context",
    label: "图形上下文丢失",
    release: 18977,
    os: 3,
    ram: 1,
    ops: [normal("C"), hitch(710, "C", { lost: true, action: 4 }), normal("C")],
  },
  {
    id: "repeats",
    label: "多次重练时的重复输入停顿",
    release: 18977,
    os: 4,
    ram: 3,
    ops: [
      normal("E"),
      ...Array.from({ length: 4 }, () => [
        hitch(130, "E", { input: 115, action: 5 }),
        normal("E", 60),
      ]).flat(),
    ],
  },
  { id: "cap30", label: "游戏明确锁定 30 帧，稳定运行", ops: [frame(180, 1000 / 30, "A", { hz: 30 })] },
  {
    id: "bothslow",
    label: "不同场景中两段持续掉帧",
    ops: [frame(75, 40, "A", { draw: 29 }), frame(120, 25, "B", { sim: 21 })],
  },
  { id: "low", label: "目标未知，低速回调", ops: [frame(75, 40, "A", { hz: 0 })] },
  {
    id: "afterPause",
    label: "暂停后重新估计高刷新节奏",
    ops: [frame(180, 1000 / 120, "A", { hz: 0 }), { pause: 30000 }, frame(360, F, "B", { hz: 0 })],
  },
  {
    id: "variable",
    label: "帧率目标在前台从 120 调为 60",
    ops: [frame(180, 1000 / 120, "A", { hz: 120 }), frame(180, F, "B", { hz: 60 })],
  },
  {
    id: "mixedSlow",
    label: "持续慢帧中夹杂一次独立长停顿",
    ops: [
      frame(60, 40, "B", { draw: 30 }),
      hitch(346, "B", { input: 300, action: 1 }),
      frame(60, 40, "B", { draw: 30 }),
    ],
  },
  {
    id: "wait",
    label: "无计时证据的前台中断",
    ops: [normal("A"), hitch(12500, "A", { sim: 0, bg: 0, draw: 0 }), normal("B")],
  },
  { id: "pauseOnly", label: "不足一秒的短样本", ops: [normal("A", 14)] },
  {
    id: "fifty",
    label: "目标 60，传送带持续 50 帧",
    ops: [normal("A", 300), frame(155, 20, "B", { draw: 16 }), normal("C", 300)],
  },
  {
    id: "ninety",
    label: "目标 120，稳定回落为 90 帧",
    ops: [frame(180, 1000 / 120, "A", { hz: 120 }), frame(240, 1000 / 90, "B", { hz: 120, sim: 7 })],
  },
  {
    id: "mild90",
    label: "目标 90，稳定回落为 72 帧",
    ops: [frame(200, 1000 / 72, "A", { hz: 90, draw: 10 })],
  },
  {
    id: "shiver",
    label: "偶尔慢半拍，短时抖动有补偿",
    ops: Array.from({ length: 32 }, () => [
      frame(1, 20, "A"),
      frame(1, 2 * F - 20, "A"),
      normal("A", 5),
    ]).flat(),
  },
  { id: "sparse", label: "平稳中偶发一帧偏慢", ops: [normal("A", 180), frame(1, 21, "A"), normal("A", 180)] },
  { id: "brief", label: "不足一秒的小幅帧率变化", ops: [normal("A"), frame(40, 20, "B"), normal("A")] },
  {
    id: "clip",
    label: "低内存配置下记录提前滚出",
    capacity: 256,
    ops: [normal("A"), hitch(480, "A"), normal("B", 300)],
  },
];
const index = { A: 1, B: 2, C: 3, M: 4, E: 5 };
function replay(spec) {
  const meter = M.create({
    release: spec.release || 2364,
    os: spec.os ?? 4,
    ram: spec.ram ?? 3,
    book,
    capacity: spec.capacity ?? 32768,
  });
  let high = spec.id === "high" || spec.id === "refresh";
  for (const op of spec.ops) {
    if (op.pause) {
      meter.pause();
      high = false;
      continue;
    }
    const c = {
      scene: index[op.where],
      action: op.action ?? (op.input ? 1 : 0),
      profile: op.profile ?? 1,
      menu: op.where === "M",
      hz: op.hz ?? (high ? 120 : 60),
      lost: op.lost,
    };
    const w = {
      logic: op.sim ?? 1,
      background: op.bg ?? 1,
      draw: op.draw ?? 2,
      input: op.input ?? 0,
      fx: op.fx ?? 0,
    };
    for (let i = 0; i < op.count; i++) meter.interval(op.gap, c, w);
  }
  const { code, raw, local } = meter.summary();
  return { id: spec.id, label: spec.label, code, public: C.decode(code, book), raw, local };
}
const run = () => [...examples, ...base].map(replay);
module.exports = { examples, base, replay, run, book };
if (!module.parent) {
  const result = run();
  for (const r of result)
    console.log(
      [
        r.id,
        r.code.length,
        r.code,
        r.public.points
          .map((p) =>
            [p.scene, p.action, p.kind, p.gap ?? p.fps, p.part, p.cost, p.span ?? p.hits, p.share].join("/"),
          )
          .join(" + "),
      ].join("\t"),
    );
}
