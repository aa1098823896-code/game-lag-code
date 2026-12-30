"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  z = require("node:zlib"),
  perf = require("node:perf_hooks").performance;
const sdk = require("../dist/game-lag-code.js"),
  book = require("../examples/catalog.json"),
  reader = require("../src/report.js");
const n = 60000;
const ctx = { scene: 1, profile: 1, action: 0, hz: 60 },
  load = { logic: 2, draw: 4.3, background: 1.4 };
let keep = 0;
function distribution(a) {
  a.sort((a, b) => a - b);
  return {
    runs: a.length,
    median: +a[a.length >> 1].toFixed(4),
    p95: +a[Math.ceil(a.length * 0.95) - 1].toFixed(4),
  };
}
function time(work, loops = 17, scale = 1, warm = 4) {
  const results = [];
  for (let j = 0; j < warm + loops; j++) {
    const start = perf.now();
    work(j);
    const elapsed = perf.now() - start;
    if (j >= warm) results.push(elapsed * scale);
  }
  return distribution(results);
}
const fresh = (capacity = 32768) => sdk.create({ book, release: 2364, os: 4, ram: 3, hz: 60, capacity });
const meter = fresh();
const frame = time(
  () => {
    meter.reset();
    for (let j = 0; j < n; j++) {
      meter.begin((j * 1000) / 60, ctx);
      meter.cost(2, 1.8);
      meter.cost(3, 1.1);
      meter.cost(4, 3.2);
    }
    keep += meter.bytes;
  },
  17,
  1000 / n,
);
const interval = time(
  () => {
    meter.reset();
    for (let j = 0; j < n; j++) meter.interval(1000 / 60, ctx, load);
    keep += meter.bytes;
  },
  17,
  1000 / n,
);
// Alternate order and report the distribution of paired differences. Resolution,
// tiering and scheduling can produce negative values on near-identical loops.
function highlightsBench() {
  const options = { book, release: 2364, hz: 60, document: null };
  const off = sdk.create({ ...options, sessionHighlights: false });
  const on = sdk.create(options);
  const result = { extraArrayBytes: on.bytes - off.bytes };
  function measure(m, pattern) {
    m.reset();
    let stamp = 0;
    m.begin(stamp, ctx);
    const start = perf.now();
    for (let i = 0; i < n; i++) {
      m.cost(2, 1.8);
      m.cost(3, 1.1);
      m.cost(4, 3.2);
      stamp += pattern[i % pattern.length];
      m.begin(stamp, ctx);
    }
    const us = ((perf.now() - start) * 1000) / n;
    keep += m.sequence;
    return us;
  }
  const fine = 1000 / 60;
  for (const [name, pattern] of Object.entries({
    normal60: [fine],
    mixed: [275, ...Array(24).fill(fine), ...Array(20).fill(50), ...Array(24).fill(fine)],
    slow: [50],
  })) {
    const baseline = [],
      enabled = [],
      paired = [];
    for (let i = 0; i < 20; i++) {
      const a = measure(i % 2 ? on : off, pattern);
      const b = measure(i % 2 ? off : on, pattern);
      if (i < 4) continue;
      const [x, y] = i % 2 ? [b, a] : [a, b];
      baseline.push(x);
      enabled.push(y);
      paired.push(y - x);
    }
    result[name] = {
      offUs: distribution(baseline),
      onUs: distribution(enabled),
      pairedExtraUs: distribution(paired),
    };
  }
  on.dispose();
  off.dispose();
  return result;
}
const session = highlightsBench();
const examples = {};
for (const [name, capacity, hz, stall] of [
  ["normal60", 32768, 60, 0],
  ["normal120", 32768, 120, 0],
  ["slow45", 32768, 60, 24],
  ["small", 8192, 120, 0],
  ["changes", 32768, 60, -1],
]) {
  const m = fresh(capacity);
  for (let j = 0; j < hz * 182; j++) {
    ctx.hz = hz;
    ctx.scene = stall < 0 ? 1 + (j % 3) : 1 + (Math.floor(j / 240) % 3);
    const rare = j % 1021 === 0 && stall !== -1;
    m.interval(rare ? 135 : stall > 0 ? stall : 1000 / hz, ctx, rare ? { logic: 113 } : load);
  }
  let result;
  const snapshot = time(() => {
    result = m.snapshot();
    keep += result.code.length;
  }, 25);
  examples[name] = {
    frames: result.local.frames,
    retainedMs: result.local.ms,
    preallocatedBytes: m.bytes,
    limited: result.local.clipped,
    exportMs: snapshot,
    segments: result.local.segments,
  };
  m.dispose();
}
const codes = require("./replay.cjs")
    .run()
    .map((t) => t.code),
  comments = Array.from({ length: 1000 }, (_, i) => "掉帧 " + codes[i % codes.length]).join("\n");
const batch = time(() => {
  const a = reader.analyze(comments, book);
  keep += a.rows.length;
});
const blob = fs.readFileSync(path.join(__dirname, "../dist/game-lag-code.js"));
const result = {
  when: new Date().toISOString(),
  version: process.version,
  arch: process.arch,
  frameUs: frame,
  closedIntervalUs: interval,
  session,
  examples,
  read1000ms: batch,
  bundleBytes: blob.length,
  gzipBytes: z.gzipSync(blob, { level: 9 }).length,
  keep,
  note: "本机脚本微测。包括人工时间戳、入环和三个分项累加。导出含现场选择、摘要和反馈口令。批量使用混合模拟评论。均不含真实渲染、硬件读取、界面、网络和剪贴板成本。changes 刻意每帧切场。",
};
console.log(JSON.stringify(result));
