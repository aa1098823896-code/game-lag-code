/*! Game Lag Code · 游戏卡顿反馈码 | Wire format v1 | MIT */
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
    if (bits.length !== 17 + 23 * (type + 2)) throw Error("反馈码位宽错误");
    let out = "F" + (type + 1 + 4 * Number(bits[2])) + group(parseInt(bits.slice(3, 17), 2), 3);
    for (let i = 17; i < bits.length; i += 23) out += " " + group(parseInt(bits.slice(i, i + 23), 2), 5);
    return out;
  }
  function unpackText(s) {
    if (!/^F[1-8]/.test(s)) throw Error("未知格式，请检查前缀或更新解析器");
    const x = Number(s[1]) - 1,
      type = x % 4;
    if (s.length !== sizes[type]) throw Error("反馈码缺字或多字，请重新复制");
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
    if (typeof text !== "string" || text.length > 512) throw Error("请粘贴一条完整反馈码");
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
      if (n === 9 || n === 0) bad = "未识别的反馈码前缀";
      if (word.length === need && /[A-Z0-9]/.test(raw[i] || "")) bad = "反馈码后多了字符，请检查分隔";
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
        // first、file、flight 等普通英文单词不得被当成损坏的反馈码。
        if (/[IL]/.test(m[0][1]) || !/^[F][0-9][0-9BCDFGHJKMNPQRSTVWXYZ]{2}/.test(canon(word))) continue;
        if (start >= badUntil) {
          errors.push({ at: start + 1, message: e.message });
          const boundary = raw.indexOf("\n", start);
          badUntil = boundary < 0 ? i : Math.min(i, boundary);
        }
        // 从前缀后继续查找，绝不能跳到残码所期待的尾端。即使只缺一位也能找回后面的整码。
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
