/*! Game Lag Code 1.2.1 · 游戏卡顿反馈口令 | MIT | github.com/aa1098823896-code/game-lag-code */
(function (root) {
"use strict";
const library=Object.create(null);
(function(module,require){
/*! Game Lag Code · 游戏卡顿反馈口令 | Wire format v1 | MIT */
(function (root, make) {
  const api = make();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FrameCode = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const letters = "BCDFGHJKMNPQRSTVWXYZ",
    digits = "0123456789";
  function integerPatterns(n) {
    // 1 表示辅音，0 表示数字。先采用较均匀的字母与数字组合，然后按二进制顺序。
    const preferred =
      n === 3
        ? ["101", "010", "100", "110", "011", "001"]
        : ["10101", "01010", "10010", "01001", "10110", "01101", "11010", "01011", "10011", "11001"];
    const set = new Set(preferred);
    for (let i = 1; i < 1 << n; i++) {
      const s = i.toString(2).padStart(n, "0");
      if (!s.includes("111") && !s.includes("000")) set.add(s);
    }
    let base = 0;
    return Array.from(set, (s) => {
      const alph = Array.from(s, (ch) => (ch === "1" ? letters : digits));
      const size = alph.reduce((a, b) => a * b.length, 1);
      const row = { s, alph, base, size };
      base += size;
      return row;
    });
  }
  const pats = { 3: integerPatterns(3), 5: integerPatterns(5) };
  function group(n, width) {
    const a = pats[width].find((row) => n < row.base + row.size);
    if (!a) throw Error("字组范围错误");
    n -= a.base;
    let s = "";
    for (let j = width - 1; j >= 0; j--) {
      const c = a.alph[j];
      s = c[n % c.length] + s;
      n = Math.floor(n / c.length);
    }
    return s;
  }
  function unpackGroup(s) {
    const pattern = s.replace(/[0-9]/g, "0").replace(/[A-Z]/g, "1"),
      row = pats[s.length]?.find((r) => r.s === pattern);
    if (!row) throw Error("字组排列无效，请重新复制");
    let v = 0;
    for (let k = 0; k < s.length; k++) {
      const c = row.alph[k],
        d = c.indexOf(s[k]);
      if (d < 0) throw Error("有无效字母");
      v = v * c.length + d;
    }
    return bin(row.base + v, s.length === 3 ? 14 : 23);
  }
  // F 是协议代际。第二位表示段数及构建号的最高位。总位数包含另外编码的 2 个类型位。
  function packText(bits) {
    const type = parseInt(bits.slice(0, 2), 2);
    if (bits.length !== 17 + 23 * (type + 2)) throw Error("反馈口令位宽错误");
    let out = "F" + (type + 1 + 4 * Number(bits[2])) + group(parseInt(bits.slice(3, 17), 2), 3);
    for (let i = 17; i < bits.length; i += 23) out += " " + group(parseInt(bits.slice(i, i + 23), 2), 5);
    return out;
  }
  function unpackText(s) {
    if (!/^F[1-8]/.test(s)) throw Error("未知格式，请检查前缀或更新解析器");
    const x = Number(s[1]) - 1,
      type = x % 4;
    if (s.length !== sizes[type]) throw Error("反馈口令缺字或多字，请重新复制");
    let bits = bin(type, 2) + (x >> 2) + unpackGroup(s.slice(2, 5));
    for (let i = 5; i < s.length; i += 5) bits += unpackGroup(s.slice(i, i + 5));
    return { bits, type };
  }

  const hz = [0, 24, 30, 40, 45, 50, 60, 72, 90, 120, 144, 165, 240, 60, 90, 120];
  const osNames = [
    "平台未知",
    "安卓",
    "苹果手机或平板",
    "微软桌面系统",
    "苹果电脑",
    "Linux（开源系统）",
    "游戏主机",
    "其他平台",
  ];
  const ramNames = [
    "内存未知",
    "内存不超过 4 GB（吉字节）",
    "内存超过 4 且不超过 8 GB（吉字节）",
    "内存高于 8 GB（吉字节）",
  ];
  const phases = [
    "未分项",
    "输入处理",
    "游戏逻辑",
    "背景更新",
    "绘制提交",
    "资源载入与解码",
    "界面与布局",
    "特效更新",
    "物理模拟",
    "音频处理",
    "存取数据",
    "脚本任务",
    "原生垃圾回收",
    "图形上下文中断",
    "多项共同耗时",
    "计时不足，原因待查",
  ];
  const ages = [0, 2, 5, 10, 20, 45, 90, 120],
    spans = [0, 0.5, 1, 2, 3, 5, 10, 30],
    shares = [0, 10, 20, 33, 50, 75, 90, 100];
  const seq = (from, count, step = 1) => Array.from({ length: count }, (_, i) => from + i * step);
  const gaps = [
    ...seq(0, 128),
    ...seq(128, 64, 2),
    ...seq(256, 32, 8),
    ...seq(512, 16, 32),
    1000,
    1250,
    1500,
    1750,
    2000,
    2500,
    3000,
    3500,
    4000,
    4500,
    5000,
    5500,
    6000,
    8000,
    10000,
    30000,
  ];
  const costs = [
    ...seq(0, 96),
    ...seq(96, 16, 2),
    ...seq(128, 8, 8),
    ...seq(192, 4, 16),
    256,
    384,
    512,
    1024,
  ];
  const baseline = [
    ...seq(0, 31),
    ...seq(32, 15, 2),
    64,
    68,
    72,
    75,
    80,
    84,
    90,
    96,
    100,
    105,
    110,
    115,
    120,
    130,
    144,
    165,
    200,
    240,
  ];
  const sizes = [15, 20, 25, 30];
  function integer(x, max, label, min = 0) {
    if (!Number.isInteger(x) || x < min || x > max) throw Error(label + "超出范围");
    return x;
  }
  function num(n, name) {
    if (!Number.isFinite(n) || n < 0) throw Error(name + "不是非负数");
    return n;
  }
  function lower(a, x) {
    num(x, "分档读数");
    let l = 0,
      h = a.length;
    while (l + 1 < h) {
      const m = (l + h) >> 1;
      if (a[m] <= x + 1e-7) l = m;
      else h = m;
    }
    return l;
  }
  function nearest(a, n) {
    const k = lower(a, n);
    return k + 1 < a.length && n - a[k] > a[k + 1] - n ? k + 1 : k;
  }
  function bound(a, n) {
    const i = a.indexOf(n);
    return i >= 0 && i + 1 < a.length ? a[i + 1] : null;
  }
  function bin(v, n) {
    return integer(v, Math.pow(2, n) - 1, "字段")
      .toString(2)
      .padStart(n, "0");
  }
  // CRC-16/CCITT-FALSE 只检错。输入为前缀的两字节和高位在前、右补零的有效载荷。
  function check(bits) {
    let crc = 65535;
    function octet(c) {
      crc ^= c << 8;
      for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 32768 ? 0x1021 : 0)) & 65535;
    }
    octet(70);
    octet(49);
    for (let i = 0; i < bits.length; i += 8) octet(parseInt(bits.slice(i, i + 8).padEnd(8, "0"), 2));
    return crc;
  }
  function catalogEntry(book, id) {
    return book && Object.prototype.hasOwnProperty.call(book, id) ? book[id] : null;
  }
  function compactIndex(a, b, entry) {
    if (
      !entry ||
      !Array.isArray(entry.routes) ||
      b.kind !== "hitch" ||
      a.profile !== b.profile ||
      a.rate !== b.rate ||
      b.hits !== 1
    )
      return -1;
    return entry.routes.findIndex((r) => r[0] === b.scene && r[1] === b.action);
  }
  function presetIndex(p, entry) {
    if (
      !entry ||
      !Array.isArray(entry.presets) ||
      p.kind !== "hitch" ||
      p.hits !== 1 ||
      p.age === null ||
      p.age >= 5
    )
      return -1;
    return entry.presets.findIndex(
      (r) => r[0] === p.scene && r[1] === p.action && r[2] === p.profile && r[3] === p.rate,
    );
  }
  function validatePoint(p) {
    integer(p.scene, 1023, "场景");
    integer(p.rate, 15, "刷新目标");
    integer(p.profile, 15, "画质档位");
    if (p.kind === "base") {
      num(p.fps, "平均帧率");
      if (p.seconds !== undefined) num(p.seconds, "采样秒数");
      return;
    }
    integer(p.action, 7, "动作");
    integer(p.part, 15, "计时环节");
    num(p.cost, "分项耗时");
    if (p.part === 0 && p.cost !== 0) throw Error("无分项时不能带耗时");
    if (p.kind === "hitch") {
      if (num(p.gap, "停顿") < 1) throw Error("停顿时间异常");
      if (p.cost > p.gap + 1) throw Error("分项超过帧间隔");
      integer(p.hits, 65535, "独立停顿数", 1);
      if (!p.compact) num(p.age, "发生时距");
    } else if (p.kind === "slow") {
      num(p.fps, "片段帧率");
      num(p.span, "片段时长");
      num(p.share, "慢帧占比");
      if (p.share > 100 || p.rate === 0) throw Error("慢帧统计无效");
    } else throw Error("事件类型不支持");
  }
  function encode(o, book, options = {}) {
    if (!Array.isArray(o.points) || o.points.length < 1 || o.points.length > 2) throw Error("需一至两个事件");
    const [a, b] = o.points;
    integer(o.release, 32767, "构建号", 1);
    integer(o.os, 7, "系统");
    integer(o.ram, 3, "内存");
    for (const p of o.points) validatePoint(p);
    if (b && (a.kind === "base" || b.kind === "base")) throw Error("平稳概况不能有第二条");
    const e = options.full ? null : catalogEntry(book, o.release);
    const route = b ? compactIndex(a, b, e) : -1,
      pa = presetIndex(a, e),
      pb = b ? presetIndex(b, e) : -1;
    const short = pa >= 0 && pa < 32 && (!b || (pb >= 0 && pb < 16));
    const type = a.kind === "base" ? 0 : short ? Number(!!b) : !b ? 1 : route >= 0 && route < 32 ? 2 : 3;
    let bits = "";
    const put = (v, n) => {
      bits += bin(v, n);
    };
    put(type, 2);
    put(o.release, 15);
    put(o.os, 3);
    put(o.ram, 2);
    function point(p) {
      const slow = p.kind === "slow";
      put(+slow, 1);
      put(p.scene, 10);
      put(p.action, 3);
      put(p.rate, 4);
      put(p.profile, 4);
      put(p.part, 4);
      put(slow ? Math.min(255, Math.round(p.fps)) : lower(gaps, p.gap), 8);
      put(lower(costs, p.cost), 7);
      put(slow ? lower(spans, p.span) : Math.min(7, p.hits), 3);
      put(slow ? lower(shares, p.share) : lower(ages, p.age), 3);
    }
    function mini(p, index, width) {
      put(index, width);
      put(p.part, 4);
      put(lower(gaps, p.gap), 8);
      put(lower(costs, p.cost), 7);
    }
    if (short) {
      mini(a, pa, 5);
      if (b) mini(b, pb, 4);
      put(1, 1);
    } else if (type === 0) {
      put(a.scene, 10);
      put(a.rate, 4);
      put(a.profile, 4);
      put(a.seconds !== undefined && a.seconds < 0.99999 ? 0 : Math.max(1, nearest(baseline, a.fps)), 6);
      put(0, 1);
    } else {
      point(a);
      if (type === 1) put(0, 1);
      if (type === 2) mini(b, route, 5);
      if (type === 3) point(b);
    }
    put(check(bits), 16);
    return packText(bits);
  }
  function norm(s) {
    if (typeof s !== "string" || s.length > 262144) throw Error("每批最多 262144 个字符");
    return s
      .normalize("NFKC")
      .toUpperCase()
      .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "")
      .replace(/[‐‑‒–—−﹣]/g, "-");
  }
  function canon(s) {
    return s
      .replace(/[\s_\-·]/g, "")
      .replace(/[IL]/g, "1")
      .replace(/O/g, "0");
  }
  function decode(text, book) {
    if (typeof text !== "string" || text.length > 512) throw Error("请粘贴一条完整反馈口令");
    const s = canon(norm(text));
    const { type, bits } = unpackText(s);
    const payload = bits.slice(0, -16);
    if (check(payload) !== parseInt(bits.slice(-16), 2)) throw Error("校验未通过，请重新复制");
    let i = 0;
    const get = (n) => {
      const v = parseInt(payload.slice(i, i + n), 2);
      i += n;
      return v;
    };
    get(2);
    const release = get(15),
      os = get(3),
      ram = get(2),
      entry = catalogEntry(book, release);
    if (!release) throw Error("构建号缺失");
    function point() {
      const slow = get(1),
        scene = get(10),
        action = get(3),
        rate = get(4),
        profile = get(4),
        part = get(4),
        v = get(8),
        cost = costs[get(7)],
        k = get(3),
        m = get(3);
      return Object.assign(
        { scene, action, rate, profile, part, cost },
        slow
          ? { kind: "slow", fps: v, span: spans[k], share: shares[m] }
          : { kind: "hitch", gap: gaps[v], hits: k, age: ages[m] },
      );
    }
    function preset(width) {
      const key = get(width),
        row = entry?.presets?.[key];
      return {
        kind: "hitch",
        preset: key,
        scene: row?.[0] ?? null,
        action: row?.[1] ?? null,
        profile: row?.[2] ?? 0,
        rate: row?.[3] ?? 0,
        part: get(4),
        gap: gaps[get(8)],
        cost: costs[get(7)],
        hits: 1,
        age: 0,
        recent: true,
      };
    }
    const short = type <= 1 && payload.endsWith("1"),
      points = [];
    if (short) {
      points.push(preset(5));
      if (type === 1) points.push(preset(4));
      get(1);
    } else if (type === 0) {
      const scene = get(10),
        rate = get(4),
        profile = get(4),
        f = get(6);
      get(1);
      points.push({ kind: "base", scene, rate, profile, fps: baseline[f], seconds: f ? 1 : 0 });
    } else {
      const a = point();
      points.push(a);
      if (type === 1) get(1);
      if (type === 2) {
        const route = get(5),
          pair = entry?.routes?.[route];
        points.push({
          kind: "hitch",
          compact: true,
          route,
          scene: pair?.[0] ?? null,
          action: pair?.[1] ?? null,
          rate: a.rate,
          profile: a.profile,
          part: get(4),
          gap: gaps[get(8)],
          cost: costs[get(7)],
          hits: 1,
          age: null,
        });
      }
      if (type === 3) points.push(point());
    }
    if (i !== payload.length) throw Error("长度不符");
    for (const p of points) {
      if (p.kind === "hitch") {
        if (!p.hits || !p.gap || (bound(gaps, p.gap) !== null && p.cost >= bound(gaps, p.gap) + 1))
          throw Error("停顿统计不一致");
      }
      if (p.kind === "slow" && !p.rate) throw Error("慢帧基准缺失");
      if (p.kind !== "base" && !p.part && p.cost) throw Error("分项统计不一致");
    }
    return { format: 1, type, release, os, ram, points, code: s.match(/.{5}/g).join(" "), known: !!entry };
  }

  // 从整段评论摘取。已知长度防止吞掉下一条英文评论，未通过校验的内容绝不猜修。
  function scan(text, book) {
    const raw = norm(text),
      rows = [],
      errors = [],
      seen = new Map();
    let repeat = 0,
      badUntil = -1;
    const match = /F[0-9IL]/g;
    for (let m; (m = match.exec(raw)); ) {
      if (m.index > 0 && /[A-Z0-9]/.test(raw[m.index - 1])) continue;
      if (repeat + rows.length + errors.length >= 1000) throw Error("一次最多处理 1000 个候选，请分批粘贴");
      const start = m.index,
        head = canon(m[0]),
        n = Number(head[1]);
      const need = sizes[(n - 1) & 3];
      let i = match.lastIndex,
        word = m[0],
        bad = "";
      while (i < raw.length && word.length < need && i - start < 240) {
        if (/[A-Z0-9]/.test(raw[i])) {
          word += raw[i];
          i++;
        } else if (/[\s\-_·]/.test(raw[i])) i++;
        else break;
      }
      if (word.length < 3 && i - start <= 3) continue;
      if (n === 9 || n === 0) bad = "未识别的反馈口令前缀";
      if (word.length === need && /[A-Z0-9]/.test(raw[i] || "")) bad = "反馈口令后多了字符，请检查分隔";
      try {
        if (bad) throw Error(bad);
        const v = decode(word, book);
        const prior = seen.get(v.code);
        if (prior) {
          prior.copies++;
          repeat++;
        } else {
          v.copies = 1;
          seen.set(v.code, v);
          rows.push(v);
        }
        match.lastIndex = i;
      } catch (e) {
        // first、file、flight 等普通英文单词不得被当成损坏的反馈口令。
        if (/[IL]/.test(m[0][1]) || !/^[F][0-9][0-9BCDFGHJKMNPQRSTVWXYZ]{2}/.test(canon(word))) continue;
        if (start >= badUntil) {
          errors.push({ at: start + 1, message: e.message });
          const boundary = raw.indexOf("\n", start);
          badUntil = boundary < 0 ? i : Math.min(i, boundary);
        }
        // 从前缀后继续查找，避免残缺口令吞掉后面的完整口令。
      }
    }
    return { rows, repeat, errors };
  }
  function validateBook(book) {
    if (!book || typeof book !== "object" || Array.isArray(book)) throw Error("构建词典无效");
    function label(x) {
      if (typeof x !== "string" || !x.trim() || x.length > 120 || /[\0-\x1F\x7F]/.test(x))
        throw Error("词典标签无效");
    }
    for (const [k, e] of Object.entries(book)) {
      if (k !== String(+k)) throw Error("构建号格式错误");
      integer(+k, 32767, "构建号", 1);
      if (!e || typeof e !== "object" || Array.isArray(e)) throw Error("构建条目无效");
      if (e.demo !== undefined && typeof e.demo !== "boolean") throw Error("演示标志无效");
      for (const field of ["game", "version", "channel", "artifact"]) label(e[field]);
      for (const [name, limit] of [
        ["scenes", 1023],
        ["profiles", 15],
        ["actions", 7],
      ]) {
        if (!e[name] || typeof e[name] !== "object" || Array.isArray(e[name]))
          throw Error("缺少词典 " + name);
        for (const [i, s] of Object.entries(e[name])) {
          if (i !== String(+i)) throw Error("词典索引无效");
          integer(+i, limit, "词典索引");
          label(s);
        }
      }
      if (!Array.isArray(e.routes) || e.routes.length > 32) throw Error("一个构建最多 32 条常用路线");
      if (e.presets !== undefined) {
        if (!Array.isArray(e.presets) || e.presets.length > 32) throw Error("一个构建最多 32 条快捷现场");
        const keys = new Set();
        for (const r of e.presets) {
          if (
            !Array.isArray(r) ||
            r.length !== 4 ||
            !r.every(Number.isInteger) ||
            !e.scenes[r[0]] ||
            !e.actions[r[1]] ||
            !e.profiles[r[2]] ||
            r[3] < 1 ||
            r[3] > 15
          )
            throw Error("快捷现场未登记");
          if (keys.has(r.join("."))) throw Error("快捷现场重复");
          keys.add(r.join("."));
        }
      }
      const seen = new Set();
      for (const r of e.routes) {
        if (
          !Array.isArray(r) ||
          r.length !== 2 ||
          !Number.isInteger(r[0]) ||
          !Number.isInteger(r[1]) ||
          !e.scenes[r[0]] ||
          !e.actions[r[1]]
        )
          throw Error("常用路线未登记");
        const key = r.join(".");
        if (seen.has(key)) throw Error("常用路线重复");
        seen.add(key);
      }
    }
    return book;
  }
  for (const list of [osNames, ramNames, hz, phases, ages, spans, shares, gaps, costs, baseline])
    Object.freeze(list);
  return Object.freeze({
    encode,
    decode,
    scan,
    validateBook,
    catalogEntry,
    osNames,
    ramNames,
    hz,
    phases,
    ages,
    spans,
    shares,
    gaps,
    costs,
    baseline,
    bound,
  });
});

library["./codec.js"]=module.exports;
})({exports:{}},key=>library[key]);
(function(module,require){
/*! 通用游戏性能采样器。使用宿主的主循环，不自行请求帧，不联网，不改画质。 */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(require("./codec.js"));
  else root.FrameMeter = make(root.FrameCode);
})(typeof globalThis !== "undefined" ? globalThis : this, function (C) {
  "use strict";
  const fields = [
    "input",
    "logic",
    "background",
    "draw",
    "load",
    "ui",
    "fx",
    "physics",
    "audio",
    "io",
    "script",
    "gc",
  ];
  const slots = fields.length,
    hz = C.hz,
    split = 1 << 22,
    menu = 1 << 21,
    lost = 1 << 23;
  const r2 = (n) => Math.round(n * 100) / 100;
  function valid(v, max, label) {
    if (!Number.isInteger(v) || v < 0 || v > max) throw Error(label + "无效");
    return v;
  }
  function rate(value) {
    const found = hz.indexOf(Math.round(value));
    return found < 0 ? 0 : found;
  }
  // Six bounded highlights plus scratch space for the three largest frames of the
  // current run. No per-frame history beyond the host's normal rolling buffer.
  const sessionSources = new WeakMap();
  const segmentBits = ((1 << 22) - 1) & ~(7 << 10);
  const rateBits = 15 << 13;
  const sceneBits = segmentBits & ~rateBits;
  function sustained(dur, frames, strongN, slowN, peak, budget) {
    return (
      (dur >= 499.99 && strongN >= 4 && strongN / frames >= 0.1) ||
      (dur >= 1499.99 && slowN >= 10 && slowN / frames >= 0.5 && dur - peak > 1.12 * budget * (frames - 1))
    );
  }
  function slowScore(dur, late, peak, bulk) {
    return (
      ((1000 * (late - Math.max(0, peak - bulk))) / dur) *
      Math.min(1, dur / 1500) *
      (1 + Math.min(0.6, Math.log2(1 + dur / 3000) * 0.17))
    );
  }
  function highlights() {
    const makeSlot = () => ({
      score: -1,
      tag: 0,
      seq: 0,
      when: 0,
      span: 0,
      frames: 0,
      slow: 0,
      peak: 0,
      isolateMs: 0,
      meanGap: 0,
      costs: new Float64Array(slots),
    });
    const saved = Array.from({ length: 6 }, makeSlot);
    const peaks = Array.from({ length: 3 }, makeSlot);
    const sum = new Float64Array(slots);
    let location = -1,
      segmentFirst = 0,
      segmentAt = 0,
      budget = 0,
      threshold = 0,
      strong = 0;
    let count = 0,
      startMs = 0,
      stopMs = 0,
      first = 0,
      last = 0,
      strongCount = 0;
    let totalGap = 0,
      tailTag = 0,
      tailGap = 0;
    // Unconfirmed interruptions are useful, but a suspended host can produce many.
    // Cap them at one historical slot. Explicit pauses never feed the tracker.
    // Fill unused slots first. When full, prefer actual play over menu waits,
    // matching the policy used when selecting the final incidents.
    function compare(tag, score, other) {
      if (other.score < 0) return score - other.score;
      if (score < 0) return -1;
      return (other.tag & menu) - (tag & menu) || score - other.score;
    }
    function reserve(to, offset, tag, score, gap) {
      let index = offset;
      for (let i = offset; i < offset + 3; i++) {
        if (!offset && gap >= 5000 && to[i].span >= 5000) {
          return compare(tag, score, to[i]) >= 0 ? to[i] : null;
        }
        if (compare(to[i].tag, to[i].score, to[index]) < 0) index = i;
      }
      return compare(tag, score, to[index]) >= 0 ? to[index] : null;
    }
    function spike(to, tag, seq, when, gap, costs, at, scale) {
      if (gap < 100 && !(tag & lost)) return;
      const score = Math.max(0, gap - budget) + (tag & lost ? 800 : 0);
      const dst = reserve(to, 0, tag, score, gap);
      if (!dst) return;
      dst.score = score;
      dst.tag = tag;
      dst.seq = seq;
      dst.when = when;
      dst.span = gap;
      for (let j = 0; j < slots; j++) dst.costs[j] = costs[at + j] * scale;
    }
    function emit(to) {
      if (!count) return;
      const frames = last - first + 1,
        dur = stopMs - startMs;
      const peak = peaks[0].span;
      const slow = sustained(dur, frames, strongCount, count, peak, budget);
      const bulk = count > 1 ? (totalGap - peak) / (count - 1) : peak;
      const isolate = slow ? Math.max(1.8 * bulk, 2.4 * budget) : 0;
      let excluded = 0,
        excludedMs = 0;
      while (excluded < 3 && peaks[excluded].span && peaks[excluded].span >= isolate) {
        const p = peaks[excluded++];
        spike(to, p.tag, p.seq, p.when, p.span, p.costs, 0, 1);
        excludedMs += p.span;
      }
      const used = count - excluded;
      if (!slow || used < 3) {
        for (let i = excluded; i < 3 && peaks[i].span; i++) {
          const p = peaks[i];
          spike(to, p.tag, p.seq, p.when, p.span, p.costs, 0, 1);
        }
        return;
      }
      const score = slowScore(dur, totalGap - count * budget, peak, bulk);
      const representative = excluded < 3 ? peaks[excluded].tag : tailTag;
      const dst = reserve(to, 3, representative, score, 0);
      if (!dst) return;
      dst.score = score;
      dst.seq = last;
      dst.when = stopMs;
      dst.span = dur;
      dst.peak = peak;
      dst.isolateMs = isolate;
      dst.frames = frames;
      dst.slow = count;
      dst.tag = representative;
      dst.meanGap = (totalGap - excludedMs) / used;
      for (let j = 0; j < slots; j++) {
        let cost = sum[j];
        for (let i = 0; i < excluded; i++) cost -= peaks[i].costs[j];
        dst.costs[j] = Math.max(0, cost / used);
      }
    }
    function flush() {
      if (!count) return;
      emit(saved);
      count = strongCount = totalGap = tailGap = 0;
      for (let i = 0; i < 3; i++) peaks[i].span = 0;
      sum.fill(0);
    }
    function push(gap, tag, cpu, at, seq, now) {
      const key = tag & segmentBits;
      if (location !== key || tag & split) {
        flush();
        location = key;
        segmentFirst = seq;
        segmentAt = now - gap;
        const rate = hz[(tag >>> 13) & 15];
        budget = rate ? 1000 / rate : 0;
        threshold = rate ? Math.max(budget + 0.8, 1.12 * budget) : Infinity;
        strong = rate ? Math.max(budget + 2, 1.35 * budget) : Infinity;
      }
      if (count && now - gap - stopMs > 180) flush();
      if (gap >= 5000 || tag & lost || !budget) {
        flush();
        spike(saved, tag, seq, now, gap, cpu, at, 0.1);
        return;
      }
      if (gap <= threshold) return;
      if (!count) {
        first = seq;
        startMs = now - gap;
      }
      last = seq;
      stopMs = now;
      count++;
      totalGap += gap;
      if (gap > strong) strongCount++;
      for (let j = 0; j < slots; j++) sum[j] += cpu[at + j] / 10;
      // Keep the three largest slow frames individually so a hitch embedded in a
      // slow run can be separated from the run's per-section averages at export.
      if (gap <= peaks[2].span) {
        if (gap > tailGap) {
          tailGap = gap;
          tailTag = tag;
        }
        return;
      }
      const p = peaks[2];
      if (p.span > tailGap) {
        tailGap = p.span;
        tailTag = p.tag;
      }
      let i = 2;
      while (i && gap > peaks[i - 1].span) {
        peaks[i] = peaks[i - 1];
        i--;
      }
      peaks[i] = p;
      p.span = gap;
      p.seq = seq;
      p.tag = tag;
      p.when = now;
      for (let j = 0; j < slots; j++) p.costs[j] = cpu[at + j] / 10;
    }
    function read(activeMs, frames, windowFrames) {
      // Preview the unfinished run without changing it. Repeated exports are idempotent.
      let rows = saved;
      if (count) {
        rows = saved.map((p) => ({ ...p, costs: p.costs.slice() }));
        emit(rows);
      }
      const spikes = [],
        runs = [];
      for (let i = 0; i < rows.length; i++) {
        const p = rows[i];
        if (p.score < 0) continue;
        const event = {
          ...unpack(p.tag),
          sequence: p.seq,
          archived: p.seq - (i < 3 ? 0 : p.frames - 1) <= frames - windowFrames,
          age: Math.max(0, (activeMs - p.when) / 1000),
          score: p.score,
          index: null,
          local: null,
        };
        if (i < 3)
          spikes.push({
            ...event,
            ...charge(p.costs, p.span, p.tag & lost),
            kind: "hitch",
            hits: 1,
            gap: p.span,
            costs: Array.from(p.costs, r2),
          });
        else
          runs.push({
            ...event,
            ...charge(p.costs, p.meanGap, false),
            kind: "slow",
            frames: p.frames,
            slowN: p.slow,
            peak: p.peak,
            isolateMs: p.isolateMs,
            fps: (1000 * p.frames) / p.span,
            span: p.span / 1000,
            share: (100 * p.slow) / p.frames,
            means: Array.from(p.costs, r2),
          });
      }
      const rank = (a, b) => b.score - a.score || b.sequence - a.sequence;
      return { activeMs, frames, spikes: spikes.sort(rank), runs: runs.sort(rank) };
    }
    function reset() {
      segmentFirst = segmentAt = 0;
      count = strongCount = totalGap = tailGap = first = last = tailTag = startMs = stopMs = 0;
      location = -1;
      sum.fill(0);
      for (const p of [...saved, ...peaks]) {
        p.score = -1;
        p.tag = p.seq = p.when = p.span = p.frames = p.slow = p.peak = p.isolateMs = p.meanGap = 0;
        p.costs.fill(0);
      }
    }
    // The final segment can still be shorter than the slow-run threshold.
    function tail(activeMs, sequence) {
      return {
        ...unpack(location),
        sequence,
        frames: sequence - segmentFirst + 1,
        span: (activeMs - segmentAt) / 1000,
      };
    }
    return { push, flush, read, reset, tail, bytes: (saved.length + peaks.length + 1) * sum.byteLength };
  }

  // Hosts with their own ring may feed a lightweight session tracker continuously
  // and replay only their most recent contiguous suffix at copy time.
  function createSession(options) {
    return makeMeter(options, true);
  }

  // A short replay may start after the steady frames that established 60/90/120.
  // Recover only rates already measured for these exact, retained intervals.
  // Never extend one to adjacent frames, a different scene or across a pause.
  function replayContext(session, tail, ctx, dt, first, length) {
    let result = ctx;
    const offset = session.frames - length;
    function restore(p) {
      if (p.sequence <= offset || p.rate < 13) return;
      const last = p.sequence - offset - 1;
      const begin = last + 1 - (p.frames || 1);
      const start = Math.max(0, begin);
      const location = p.scene | (p.profile << 17) | (p.menu ? menu : 0);
      let change = false,
        ms = 0;
      for (let k = start; k <= last; k++) {
        const slot = (first + k) % ctx.length,
          tag = result[slot];
        const rate = (tag >>> 13) & 15;
        if (rate > 0 && rate < 13) return; // A host-provided target takes precedence.
        if ((tag & sceneBits) !== location || (k > start && tag & split)) return;
        if (p.kind === "hitch" && (p.action !== ((tag >>> 10) & 7) || p.lost !== !!(tag & lost))) return;
        if (rate !== p.rate) change = true;
        ms += dt[slot];
      }
      const expected = p.gap ?? p.span * 1000;
      if (!change || (begin >= 0 && Math.abs(ms - expected) > Math.max(0.05, expected * 1e-6))) return;
      if (result === ctx) result = ctx.slice();
      for (let k = start; k <= last; k++) {
        const slot = (first + k) % ctx.length;
        result[slot] = (ctx[slot] & ~rateBits) | (p.rate << 13);
      }
    }
    restore(tail);
    session.runs.forEach(restore);
    session.spikes.forEach(restore);
    return result;
  }
  function create(options) {
    return makeMeter(options, false);
  }
  function makeMeter(options = {}, sessionOnly) {
    const release = valid(options.release, 32767, "构建号"),
      os = valid(options.os ?? 0, 7, "平台"),
      ram = valid(options.ram ?? 0, 3, "内存");
    if (!release) throw Error("必须指定非零构建号");
    const external = options.sessionSource;
    if (options.sessionHighlights !== undefined && typeof options.sessionHighlights !== "boolean")
      throw Error("全程摘要开关无效");
    const source = external === undefined ? null : sessionSources.get(external);
    if (
      external !== undefined &&
      (!source || source.release !== release || sessionOnly || options.sessionHighlights === false)
    )
      throw Error("全程记录与构建不匹配");
    if (sessionOnly && options.sessionHighlights === false) throw Error("独立记录器必须启用全程摘要");
    const n = sessionOnly ? 1 : valid(options.capacity ?? 32768, 131072, "记录容量");
    if (!sessionOnly && n < 128) throw Error("记录容量至少 128");
    const limit = options.historyMs ?? 180000;
    if (!Number.isFinite(limit) || limit < 1000 || limit > 180000)
      throw Error("保留时长应在 1 至 180 秒之间");
    const book = options.book || {},
      entry = C.catalogEntry(book, release);
    if (options.strict !== false && !entry) throw Error("请为采样器登记本次构建的词典");
    const dt = new Float32Array(n),
      ctx = new Uint32Array(n),
      cpu = new Uint16Array(n * slots),
      work = new Float64Array(slots);
    const defaultHz = options.hz ?? 0,
      strict = options.strict !== false;
    let head = 0,
      count = 0,
      written = 0,
      activeMs = 0,
      last = -1,
      owner = 0,
      cut = true,
      guess = 0,
      probe = 0,
      streak = 0;
    const archive = !source && options.sessionHighlights !== false ? highlights() : null;
    const bytes = dt.byteLength + ctx.byteLength + cpu.byteLength + work.byteLength + (archive?.bytes || 0);
    let generation = 0;
    const boundSequence = source?.sequence,
      boundGeneration = source?.generation;
    function pack(c) {
      const scene = valid(c.scene ?? 0, 1023, "场景"),
        action = valid(c.action ?? 0, 7, "动作"),
        profile = valid(c.profile ?? 0, 15, "画质");
      if (
        strict &&
        ((scene && !entry.scenes[scene]) ||
          (action && !entry.actions[action]) ||
          (profile && !entry.profiles[profile]))
      )
        throw Error("场景、动作或画质未登记，请检查构建词典");
      return (
        scene |
        (action << 10) |
        (rate(c.hz ?? defaultHz) << 13) |
        (profile << 17) |
        (c.menu ? menu : 0) |
        (c.lost ? lost : 0) |
        (valid(c.thermal ?? 0, 7, "系统热状态") << 24) |
        (c.pressure ? 1 << 27 : 0)
      );
    }
    function sample(gap, tag, w) {
      if (!Number.isFinite(gap) || gap <= 0 || gap > 86400000)
        throw Error("帧间隔超出范围，请检查时间单位或暂停标记");
      const fixed = (tag >>> 13) & 15;
      if (!fixed) {
        // 未给出目标时只采纳稳定的 60/90/120 节奏。暂停会重新学习，不从连续掉帧倒推更低的目标。
        const q =
          Math.abs(gap - 1000 / 120) < 0.55
            ? 15
            : Math.abs(gap - 1000 / 90) < 0.7
              ? 14
              : Math.abs(gap - 1000 / 60) < 0.95
                ? 13
                : 0;
        if (q > guess) {
          if (q !== probe) {
            probe = q;
            streak = 0;
          }
          if (++streak >= 16) {
            guess = q;
            streak = 0;
          }
        } else streak = 0;
        tag |= guess << 13;
      } else {
        guess = probe = streak = 0;
      }
      const at = head * slots;
      for (let j = 0; j < slots; j++) {
        const v = w === work ? w[j] : (w?.[fields[j]] ?? 0);
        if (!Number.isFinite(v) || v < 0) throw Error("分项耗时无效");
        cpu[at + j] = Math.min(65535, Math.round(v * 10));
      }
      dt[head] = gap;
      ctx[head] = tag | (cut ? split : 0);
      if (archive) archive.push(dt[head], ctx[head], cpu, at, written + 1, activeMs + gap);
      cut = false;
      head = (head + 1) % n;
      count = Math.min(count + 1, n);
      written++;
      activeMs += gap;
    }
    function interval(ms, c = {}, w) {
      if (last >= 0) throw Error("切换采样方式前请先暂停");
      sample(ms, pack(c), w);
    }
    // 在回调入口用同一单调时钟。下次回调结算上次场景，切场不能回写旧帧。
    function begin(now, c = {}) {
      if (!Number.isFinite(now) || now < 0) throw Error("时间戳无效");
      if (last >= 0 && now > last) sample(now - last, owner, work);
      else if (last >= 0) cut = true;
      owner = pack(c);
      last = now;
      work.fill(0);
    }
    function cost(part, ms) {
      if (last < 0) return;
      if (typeof part === "string") part = fields.indexOf(part) + 1;
      if (!Number.isInteger(part) || part < 1 || part > slots || !Number.isFinite(ms) || ms < 0)
        throw Error("分项参数无效");
      work[part - 1] += ms;
    }
    function input(action, ms) {
      if (last < 0) return;
      valid(action, 7, "动作");
      if (strict && action && !entry.actions[action]) throw Error("动作未登记");
      if (action) owner = (owner & ~(7 << 10)) | (action << 10);
      cost(1, ms);
    }
    function pause(activeUntil) {
      // 只在明确知道是玩家打开设置的前台时刻时传入参数。丢失焦点、休眠直接截断。
      if (
        last >= 0 &&
        Number.isFinite(activeUntil) &&
        activeUntil > last &&
        activeUntil - last >= Math.max(12, (1.6 * 1000) / (hz[(owner >>> 13) & 15] || 32))
      )
        sample(activeUntil - last, owner, work);
      archive?.flush();
      cut = true;
      last = -1;
      probe = guess = streak = 0;
      work.fill(0);
    }
    function reset() {
      pause();
      generation++;
      archive?.reset();
      head = count = written = activeMs = 0;
      dt.fill(0);
      ctx.fill(0);
      cpu.fill(0);
    }
    if (sessionOnly) {
      const handle = Object.freeze({
        interval,
        pause,
        reset,
        bytes,
        get sequence() {
          return written;
        },
        get activeMs() {
          return activeMs;
        },
      });
      sessionSources.set(handle, {
        release,
        tail: () => archive.tail(activeMs, written),
        get sequence() {
          return written;
        },
        get generation() {
          return generation;
        },
        read(length, ms, gap, tag) {
          // Estimation may restart when replay begins in the middle of a scene.
          const mask = sceneBits | (7 << 10) | lost;
          if (
            written < length ||
            ms > activeMs + Math.max(0.05, activeMs * 1e-6) ||
            dt[0] !== gap ||
            (ctx[0] & mask) !== (tag & mask)
          )
            throw Error("近期记录与全程记录末帧不一致");
          return archive.read(activeMs, written, length);
        },
      });
      return handle;
    }
    function summary() {
      if (!count) throw Error("还没有完整帧，请先运行游戏");
      let first = head,
        total = 0,
        length = 0;
      while (length < count) {
        const ix = (first - 1 + n) % n;
        if (length && total + dt[ix] > limit + 0.02) break;
        first = ix;
        total += dt[ix];
        length++;
      }
      if (source && (boundGeneration !== source.generation || boundSequence !== source.sequence))
        throw Error("回放期间全程记录已变化");
      const tail = (head + n - 1) % n;
      const session = source
        ? source.read(length, total, dt[tail], ctx[tail])
        : (archive?.read(activeMs, written, length) ?? null);
      return analyze({
        session,
        first,
        total,
        length,
        n,
        ctx: source ? replayContext(session, source.tail(), ctx, dt, first, length) : ctx,
        cpu,
        dt,
        release,
        os,
        ram,
        book,
        bytes,
        clipped: written > length && length === n && total < limit - 100,
        historyMs: limit,
      });
    }
    return {
      begin,
      cost,
      input,
      pause,
      reset,
      interval,
      summary,
      code: () => summary().code,
      bytes,
      get count() {
        return count;
      },
      get sequence() {
        return written;
      },
      get activeMs() {
        return activeMs;
      },
    };
  }
  function unpack(x) {
    return {
      scene: x & 1023,
      action: (x >>> 10) & 7,
      rate: (x >>> 13) & 15,
      profile: (x >>> 17) & 15,
      menu: !!(x & menu),
      lost: !!(x & lost),
      thermal: (x >>> 24) & 7,
      pressure: !!(x & (1 << 27)),
    };
  }
  function charge(costs, gap, contextLoss) {
    let max = 0,
      id = 0,
      sum = 0,
      second = 0;
    for (let j = 0; j < slots; j++) {
      const v = costs[j];
      sum += v;
      if (v > max) {
        second = max;
        max = v;
        id = j + 1;
      } else if (v > second) second = v;
    }
    if (contextLoss) return { part: 13, cost: 0 };
    if (!sum) return { part: 0, cost: 0 };
    if (sum > gap + Math.max(1, gap * 0.04)) return { part: 15, cost: 0, overlap: true };
    // 单项绝对占比或合计覆盖度不足时不强行归因。
    if (max >= gap * 0.5 || (sum >= gap * 0.68 && max >= gap * 0.35 && max >= 1.6 * second))
      return { part: id, cost: Math.min(max, gap) };
    if (sum >= gap * 0.63) return { part: 14, cost: Math.min(sum, gap) };
    return { part: 15, cost: Math.min(sum, gap) };
  }
  function analyze({
    session,
    first,
    total,
    length,
    n,
    ctx,
    cpu,
    dt,
    release,
    os,
    ram,
    book,
    bytes,
    clipped,
    historyMs,
  }) {
    const ix = (k) => (first + k) % n,
      tag = (k) => ctx[ix(k)],
      gap = (k) => dt[ix(k)],
      ms = new Float64Array(length + 1);
    const hist = new Float32Array(length),
      levels = new Map(),
      runs = [],
      spikes = [],
      books = new Map();
    let segments = 0,
      slowCount = 0,
      known = 0,
      maxIndex = 0,
      maxGap = 0,
      slowest = null,
      independent = 0;
    const costs = (k, out) => {
      const p = ix(k) * slots;
      for (let j = 0; j < slots; j++) out[j] = cpu[p + j] / 10;
      return out;
    };
    const bits = segmentBits; // 按场景、画质、目标与游玩类别切段，动作留给事件。
    for (let k = 0; k < length; k++) {
      const v = gap(k);
      ms[k + 1] = ms[k] + v;
      hist[k] = v;
      if (v > maxGap) {
        maxGap = v;
        maxIndex = k;
      }
    }
    const temp = new Float64Array(slots);
    function attach(p, at) {
      const local = { before: [], after: [], at: ms[at + 1] };
      for (let j = Math.max(0, at - 3); j < at; j++) local.before.push(r2(gap(j)));
      for (let j = at + 1; j < Math.min(length, at + 4); j++) local.after.push(r2(gap(j)));
      p.local = local;
      return p;
    }
    function segment(a, b) {
      segments++;
      const source = tag(a),
        rate = (source >>> 13) & 15,
        target = hz[rate],
        budget = target ? 1000 / target : 0;
      const threshold = target ? Math.max(budget + 0.8, 1.12 * budget) : Infinity;
      const strong = target ? Math.max(budget + 2, 1.35 * budget) : Infinity;
      const spikeCut = target ? Math.max(12, 1.65 * budget) : 50;
      const loc = source & bits;
      let meta = levels.get(loc);
      if (!meta) {
        meta = { ...unpack(loc), frames: 0, span: 0, slow: 0, peak: 0 };
        levels.set(loc, meta);
      }
      const t = ms[b] - ms[a];
      meta.frames += b - a;
      meta.span += t;
      if (target) known += b - a;
      let j = a;
      for (let i = a; i < b; i++) {
        const v = gap(i);
        meta.peak = Math.max(meta.peak, v);
        if (v > threshold) {
          slowCount++;
          meta.slow++;
        }
        if (ms[i + 1] - ms[a] >= 999.99) {
          while (j < i && ms[i + 1] - ms[j + 1] >= 999.99) j++;
          const f = v > 1000 ? 0 : i - j + 1;
          if (!slowest || f < slowest.frames)
            slowest = { frames: f, ...unpack(tag((i + j) >> 1)), age: r2((total - ms[i + 1]) / 1000) };
        }
      }
      let start = -1,
        end = -1,
        slowN = 0,
        strongN = 0,
        late = 0,
        peak = 0,
        peakIndex = -1;
      function addHitch(k) {
        const v = gap(k),
          x = tag(k);
        if (v < spikeCut && !(x & lost)) return;
        const detail = costs(k, temp),
          e = charge(detail, v, x & lost),
          p = unpack(x);
        const key = (x & ((1 << 22) - 1)) + ":" + e.part + ":" + (v >= 5000);
        let h = books.get(key);
        if (!h) {
          h = { hits: 0, last: -Infinity, event: null };
          books.set(key, h);
        }
        if (ms[k] - h.last >= 500 || h.last < ms[a]) {
          h.hits++;
          independent++;
        }
        h.last = ms[k + 1];
        if (!h.event || v > h.event.gap || v === h.event.gap) {
          h.event = {
            ...p,
            ...e,
            kind: "hitch",
            gap: v,
            age: Math.max(0, (total - ms[k + 1]) / 1000),
            index: k,
            score: Math.max(0, v - budget) + (x & lost ? 800 : 0),
          };
        }
      }
      function finishRun() {
        if (start < 0) return;
        const dur = ms[end + 1] - ms[start],
          frames = end - start + 1;
        // 温和的连续低帧率也需要定位。去掉最长帧，避免一次停顿把正常片段拉低。
        const sustain = sustained(dur, frames, strongN, slowN, peak, budget);
        if (sustain) {
          let chargeFrames = 0,
            observed = 0,
            biggest = 0,
            representative = start;
          const sums = new Float64Array(slots);
          const bulk = slowN > 1 ? (late + slowN * budget - peak) / (slowN - 1) : peak;
          for (let k = start; k <= end; k++) {
            const v = gap(k);
            if (v <= threshold) {
              if (tag(k) & lost) addHitch(k);
              continue;
            }
            if (v >= Math.max(1.8 * bulk, 2.4 * budget) || tag(k) & lost) {
              addHitch(k);
              continue;
            }
            chargeFrames++;
            observed += v;
            costs(k, temp);
            for (let w = 0; w < slots; w++) sums[w] += temp[w];
            if (v > biggest) {
              biggest = v;
              representative = k;
            }
          }
          if (chargeFrames >= 3) {
            for (let w = 0; w < slots; w++) sums[w] /= chargeFrames;
            const e = charge(sums, observed / chargeFrames, false);
            const score = slowScore(dur, late, peak, bulk);
            runs.push({
              ...unpack(tag(representative)),
              ...e,
              kind: "slow",
              fps: (1000 * frames) / dur,
              span: dur / 1000,
              share: (100 * slowN) / frames,
              index: representative,
              start,
              end,
              slowN,
              frames,
              age: (total - ms[end + 1]) / 1000,
              score,
              excessPerSecond: (1000 * late) / dur,
              peak,
              peakIndex,
              means: Array.from(sums, r2),
            });
          } else
            for (let k = start; k <= end; k++)
              if (gap(k) < Math.max(1.8 * bulk, 2.4 * budget) && !(tag(k) & lost)) addHitch(k);
        } else for (let k = start; k <= end; k++) addHitch(k);
        start = end = -1;
        slowN = strongN = late = peak = 0;
        peakIndex = -1;
      }
      for (let i = a; i < b; i++) {
        const v = gap(i);
        if (start >= 0 && ms[i] - ms[end + 1] > 180) finishRun();
        if (v >= 5000 || tag(i) & lost) {
          finishRun();
          addHitch(i);
          continue;
        }
        if (v > threshold) {
          if (start < 0) start = i;
          end = i;
          slowN++;
          if (v > strong) strongN++;
          late += v - budget;
          if (v > peak) {
            peak = v;
            peakIndex = i;
          }
        } else if (!target) addHitch(i);
      }
      finishRun();
    }
    let a = 0;
    for (let i = 1; i <= length; i++) {
      if (i === length || tag(i) & split || (tag(i) & bits) !== (tag(a) & bits)) {
        segment(a, i);
        a = i;
      }
    }
    for (const h of books.values()) {
      h.event.hits = h.hits;
      spikes.push(h.event);
    }
    // A run straddling the cut can look like a few separate hitches in the
    // truncated suffix. Select its full summary once, keeping isolated peaks.
    // Local window statistics and frame indices stay strictly window-relative.
    const previous = (items) => items?.filter((p) => p.archived) || [];
    const pastRuns = previous(session?.runs);
    const beforeWindow = (session?.frames ?? length) - length;
    const crossing = pastRuns.find((p) => p.sequence > beforeWindow);
    const through = crossing ? crossing.sequence - beforeWindow : 0;
    const liveSpikes = crossing
      ? spikes.filter((p) => p.index >= through || p.gap >= crossing.isolateMs)
      : spikes;
    const liveRuns = crossing ? runs.filter((p) => p.start >= through) : runs;
    const allH = liveSpikes.concat(previous(session?.spikes)),
      allS = liveRuns.concat(pastRuns);
    const play = allS.some((p) => !p.menu) || allH.some((p) => !p.menu);
    const eligible = (p) => !play || !p.menu;
    const sort = (a, b) =>
      b.score - a.score ||
      Number(!!a.archived) - Number(!!b.archived) ||
      (b.index ?? b.sequence) - (a.index ?? a.sequence);
    const H = allH.filter(eligible).sort(sort),
      S = allS.filter(eligible).sort(sort);
    const selected = [];
    if (S.length && H.length) selected.push(S[0], H[0]);
    else if (H.length || S.length) {
      const pool = H.length ? H : S;
      const best = pool[0];
      selected.push(best);
      const alt = pool
        .slice(1)
        .filter(
          (p) =>
            p.scene !== best.scene ||
            p.action !== best.action ||
            p.part !== best.part ||
            p.rate !== best.rate ||
            p.profile !== best.profile,
        );
      const second = alt.find((p) => p.scene !== best.scene && p.score >= 0.45 * best.score) || alt[0];
      if (second) selected.push(second);
    } else {
      const all = Array.from(levels.values());
      const anyGame = all.some((p) => !p.menu);
      const p = all.filter((p) => !anyGame || !p.menu).sort((a, b) => b.span - a.span)[0];
      selected.push({ ...p, kind: "base", fps: (1000 * p.frames) / p.span, seconds: p.span / 1000 });
    }
    // Two historic records must not hide a distinct issue that just happened.
    if (selected.length === 2 && selected.every((p) => p.archived)) {
      const liveH = H.find((p) => !p.archived),
        liveS = S.find((p) => !p.archived);
      if (liveH && liveS) {
        // Keep the stronger outlier relative to its own category's live score.
        if (liveH.score / H[0].score >= liveS.score / S[0].score) selected[1] = liveH;
        else selected[0] = liveS;
      } else if (liveH || liveS) {
        const live = liveH || liveS;
        const same = selected.findIndex(
          (p) =>
            p.kind === live.kind &&
            p.scene === live.scene &&
            p.action === live.action &&
            p.part === live.part &&
            p.profile === live.profile &&
            p.rate === live.rate,
        );
        const index =
          same !== -1
            ? same
            : selected[0].kind !== selected[1].kind && selected[0].kind === live.kind
              ? 0
              : 1;
        selected[index] = live;
      }
    }
    const clean = selected.map((p) => {
      const { kind, scene, action, rate, profile, part, cost, fps, span, share, age, gap, hits, seconds } = p;
      const f = { kind, scene, rate, profile };
      if (kind === "base") return { ...f, fps, seconds };
      if (kind === "slow") return { ...f, action, part, cost, fps, span, share };
      return { ...f, action, part, cost, age, gap, hits };
    });
    const raw = { release, os, ram, points: clean },
      code = C.encode(raw, book);
    hist.sort();
    const q = (f) => r2(hist[Math.max(0, Math.ceil(f * length) - 1)]);
    const top = (p) => {
      if (p.archived) return p;
      const result = attach({ ...p }, p.index);
      if (p.kind === "hitch") result.costs = Array.from(costs(p.index, temp), r2);
      return result;
    };
    return {
      code,
      raw,
      local: {
        session,
        bytes,
        historyMs,
        clipped,
        frames: length,
        ms: r2(total),
        fps: r2((1000 * length) / total),
        known,
        slowCount,
        segments,
        p50: q(0.5),
        p95: q(0.95),
        p99: q(0.99),
        max: r2(maxGap),
        maxAt: unpack(tag(maxIndex)),
        slowest,
        independent,
        scenes: Array.from(levels.values())
          .sort((a, b) => b.span - a.span)
          .slice(0, 32),
        selected: selected.map((p) => (p.kind === "base" ? p : top(p))),
        runs: runs.sort(sort).slice(0, 8).map(top),
        spikes: spikes.sort(sort).slice(0, 8).map(top),
      },
    };
  }
  Object.freeze(fields);
  return { create, createSession, fields, rate };
});

library["./sampler.js"]=module.exports;
})({exports:{}},key=>library[key]);
(function(module,require){
/*! 只在宿主主动调用时接入，调用 dispose 可以完整拆除。 */
(function (root, make) {
  if (typeof module === "object" && module.exports)
    module.exports = make(require("./codec.js"), require("./sampler.js"));
  else root.GameLagCode = root.FrameSlip = make(root.FrameCode, root.FrameMeter);
})(typeof globalThis !== "undefined" ? globalThis : this, function (C, M) {
  "use strict";
  function memoryGroup(gb) {
    return !Number.isFinite(gb) || gb <= 0 ? 0 : gb <= 4 ? 1 : gb <= 8 ? 2 : 3;
  }
  // 本机诊断旁证。仅存限定的数值，无字符串、系统标识、账号或路径。
  const extras = Object.freeze({
    startupMs: 3600000,
    loadMs: 3600000,
    inputToSubmitMs: 60000,
    gpuMs: 60000,
    displayMs: 60000,
    processCpuPct: 10000,
    systemCpuPct: 100,
    memoryMiB: 1048576,
    systemHeat: 4,
    networkRttMs: 60000,
    packetLossPct: 100,
    audioUnderruns: 1000000,
    qualityDrop: 15,
    scalePct: 400,
    contextLoss: 1,
    queueMs: 60000,
  });
  function create(config) {
    const meter = M.create(config),
      doc =
        config.document === undefined ? (typeof document === "object" ? document : null) : config.document;
    const win = doc?.defaultView,
      subs = [];
    let policy = "ok",
      lastError = "",
      thinTrace = null,
      loafCount = 0,
      disposed = false;
    const listening = (o, key, fn) => {
      if (o?.addEventListener) {
        o.addEventListener(key, fn);
        subs.push(() => o.removeEventListener(key, fn));
      }
    };
    const observed = new Array(128);
    let nextObservation = 0;
    function observe(field, value, frame) {
      if (
        disposed ||
        doc?.hidden ||
        typeof field !== "string" ||
        !Object.prototype.hasOwnProperty.call(extras, field) ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > extras[field]
      )
        return false;
      if (frame !== undefined && (!Number.isSafeInteger(frame) || frame < 1 || frame > meter.sequence))
        return false;
      // 未附带原始帧号就只标记读数到达时间，不向前猜分配给某个长帧。
      const serial = nextObservation++;
      observed[serial % 128] = { field, value, frame: frame ?? null, receivedAt: meter.activeMs, serial };
      return true;
    }
    const suspend = () => meter.pause();
    listening(doc, "visibilitychange", suspend);
    listening(win, "pagehide", suspend);
    listening(win, "pageshow", suspend);
    listening(doc, "freeze", suspend);
    listening(doc, "resume", suspend);
    // 扩展观测只用于本地复测，不读取源代码位置、函数名、链接或事件对象。
    if (
      config.debugFrames === true &&
      win?.PerformanceObserver?.supportedEntryTypes?.includes("long-animation-frame")
    ) {
      let po;
      try {
        thinTrace = Array(32);
        po = new win.PerformanceObserver((list) => {
          for (const v of list.getEntries()) {
            let scriptMs = 0,
              layoutMs = 0;
            for (const s of v.scripts || []) {
              scriptMs += s.duration || 0;
              layoutMs += s.forcedStyleAndLayoutDuration || 0;
            }
            thinTrace[loafCount++ % 32] = {
              start: v.startTime,
              ms: v.duration,
              blocking: v.blockingDuration,
              scriptMs,
              layoutMs,
            };
          }
        });
        po.observe({ type: "long-animation-frame", buffered: false });
        subs.push(() => po.disconnect());
      } catch {
        po?.disconnect();
        thinTrace = null;
      }
    }
    function failed(e) {
      lastError = e.message;
      policy = "incomplete";
      meter.pause();
      if (config.onError) config.onError(e);
    }
    // 采样出错只使当次样本失效，不影响游戏本身的更新和绘制。
    function begin(t, c) {
      if (disposed || doc?.hidden) return;
      try {
        meter.begin(t, c);
      } catch (e) {
        failed(e);
      }
    }
    function cost(k, ms) {
      if (!disposed)
        try {
          meter.cost(k, ms);
        } catch (e) {
          failed(e);
        }
    }
    function input(action, ms) {
      if (!disposed)
        try {
          meter.input(action, ms);
        } catch (e) {
          failed(e);
        }
    }
    function pause(t) {
      if (!disposed)
        try {
          meter.pause(t);
        } catch (e) {
          failed(e);
        }
    }
    function interval(dt, c, w) {
      if (!disposed && !doc?.hidden)
        try {
          meter.interval(dt, c, w);
        } catch (e) {
          failed(e);
        }
    }
    function check() {
      if (disposed) throw Error("采样已释放");
      if (policy !== "ok") throw Error("部分计时无效，请检查接入。" + lastError);
    }
    function snapshot() {
      check();
      const r = meter.summary();
      const start = meter.activeMs - r.local.ms,
        seq0 = meter.sequence - r.local.frames;
      r.local.observations = observed
        .filter((o) => o && o.receivedAt >= start - 0.1)
        .sort((a, b) => a.serial - b.serial)
        .map((o) => ({
          field: o.field,
          value: o.value,
          receivedAgoMs: Math.round(meter.activeMs - o.receivedAt),
          index: o.frame !== null && o.frame > seq0 ? o.frame - seq0 - 1 : null,
        }));
      if (thinTrace) r.local.browserFrames = thinTrace.filter(Boolean).sort((a, b) => a.start - b.start);
      return r;
    }
    function code() {
      check();
      return meter.code();
    }
    async function copy(options = {}) {
      return copyCode(code(), options);
    }
    function reset() {
      policy = "ok";
      lastError = "";
      meter.reset();
      observed.fill(null);
      nextObservation = 0;
      loafCount = 0;
      thinTrace?.fill(null);
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      for (const fn of subs.splice(0)) fn();
      reset();
    }
    return {
      begin,
      cost,
      input,
      pause,
      interval,
      observe,
      snapshot,
      code,
      copy,
      reset,
      dispose,
      bytes: meter.bytes,
      get sequence() {
        return meter.sequence;
      },
      get status() {
        return policy;
      },
    };
  }
  async function copyCode(code, { field, writeText } = {}) {
    // 仅复制由本协议校验过的标准字组。没有读取剪贴板的分支。
    const clean = C.decode(code).code;
    try {
      if (writeText) await writeText(clean);
      else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText)
        await navigator.clipboard.writeText(clean);
      else throw Error("不可直接写入");
      return { copied: true, code: clean };
    } catch {
      if (field) {
        field.hidden = false;
        field.value = clean;
        field.readOnly = true;
        field.focus?.();
        field.select?.();
        field.setSelectionRange?.(0, clean.length);
      }
      return { copied: false, code: clean };
    }
  }
  return {
    create,
    createSession: M.createSession,
    copyCode,
    memoryGroup,
    rate: M.rate,
    fields: M.fields,
    extras,
  };
});

library["./runtime.js"]=module.exports;
})({exports:{}},key=>library[key]);
const sdk=Object.freeze({...library["./runtime.js"],...library["./codec.js"],version:"1.2.1"});
if(typeof module==="object"&&module.exports)module.exports=sdk;
else root.GameLagCode=root.FrameSlip=sdk;
})(typeof globalThis!=="undefined"?globalThis:this);
