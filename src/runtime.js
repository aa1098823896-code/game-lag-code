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
