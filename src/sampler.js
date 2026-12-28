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
  function create(options = {}) {
    const release = valid(options.release, 32767, "构建号"),
      os = valid(options.os ?? 0, 7, "平台"),
      ram = valid(options.ram ?? 0, 3, "内存");
    if (!release) throw Error("必须指定非零构建号");
    const n = valid(options.capacity ?? 32768, 131072, "记录容量");
    if (n < 128) throw Error("记录容量至少 128");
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
    const bytes = dt.byteLength + ctx.byteLength + cpu.byteLength + work.byteLength;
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
      cut = true;
      last = -1;
      probe = guess = streak = 0;
      work.fill(0);
    }
    function reset() {
      pause();
      head = count = written = activeMs = 0;
      dt.fill(0);
      ctx.fill(0);
      cpu.fill(0);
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
      return analyze({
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
    const bits = ((1 << 22) - 1) & ~(7 << 10); // 按场景、画质、目标与游玩类别切段，动作留给事件。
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
        const repeated = dur >= 499.99 && strongN >= 4 && strongN / frames >= 0.1;
        const uniform =
          dur >= 1499.99 && slowN >= 10 && slowN / frames >= 0.5 && dur - peak > 1.12 * budget * (frames - 1);
        const sustain = repeated || uniform;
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
            const penalized = late - Math.max(0, peak - bulk);
            const score =
              ((1000 * penalized) / dur) *
              Math.min(1, dur / 1500) *
              (1 + Math.min(0.6, Math.log2(1 + dur / 3000) * 0.17));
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
    const play = runs.some((p) => !p.menu) || spikes.some((p) => !p.menu);
    const eligible = (p) => !play || !p.menu;
    const sort = (a, b) => b.score - a.score || b.index - a.index;
    const H = spikes.filter(eligible).sort(sort),
      S = runs.filter(eligible).sort(sort);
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
      const result = attach({ ...p }, p.index);
      if (p.kind === "hitch") result.costs = Array.from(costs(p.index, temp), r2);
      return result;
    };
    return {
      code,
      raw,
      local: {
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
  return { create, fields, rate };
});
