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
