/*! 开发端离线解读。只消费校验通过的公开字段，绝不把评论原文放进结果。 */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(require("./codec.js"));
  else root.FrameRead = make(root.FrameCode);
})(typeof globalThis !== "undefined" ? globalThis : this, function (C) {
  "use strict";
  const advice = [
    "先补帧内分项，复测时对齐主线程与系统时间线。",
    "复播相同输入，检查事件处理、命中测试和输入合并。",
    "在相同操作下拆开状态更新、对象遍历和规则计算。",
    "固定镜头，分别关闭背景更新、视差与离屏图层做对照。",
    "分别试降分辨率和合并绘制。提交可能含等待，需要原生工具核对图形处理器用时。",
    "区分首次载入和再次载入，分开计时读取、解码、上传。",
    "冻结界面更新，检查布局重算、文本排版与样式刷新。",
    "固定技能和敌人数，逐项减少粒子、透明层与后处理。",
    "固定物体数和步长，检查碰撞对数、子步与追帧次数。",
    "分开测音频解码、混音和首次唤醒，核对节拍偏移。",
    "对照空存档与大存档，检查序列化和同步读写。",
    "回看同一时间的脚本任务及调度，定位阻塞片段。",
    "用运行时跟踪复核回收事件和分配峰值，禁止仅凭空档猜测。",
    "复核上下文丢失前后的显存压力、资源释放与重建。",
    "多个环节都占用帧预算。按环节逐项关停，观察同路线的间隔变化。",
    "现有计时解释不了主要间隔。先对齐主线程、显示和系统跟踪，排查调度、等待或缺失的计时段。",
  ];
  function band(table, x, unit) {
    const hi = C.bound(table, x);
    return hi === null ? "至少 " + x + unit : x + " 至不足 " + hi + unit;
  }
  function duration(table, x) {
    if (x === null || x === undefined) return "未记录";
    const hi = C.bound(table, x);
    if (hi === null) return "至少 " + x + " 毫秒";
    if (hi - x <= 2) return "约 " + x + " 毫秒";
    return band(table, x, " 毫秒");
  }
  function pct(x) {
    if (x === 100) return "100%";
    return x + "% 至不足 " + C.bound(C.shares, x) + "%";
  }
  function displayHz(rate) {
    return !rate ? "目标未知" : (rate > 12 ? "估计节奏 " : "目标 ") + C.hz[rate] + " 帧/秒";
  }
  function publicPoint(p, entry) {
    const scene =
      p.scene === null
        ? "未收录的常用路线 " + (p.route ?? p.preset)
        : (entry?.scenes?.[p.scene] ?? (p.scene ? "场景 " + p.scene : "场景未知"));
    const action =
      p.kind === "base"
        ? ""
        : p.action === null
          ? "动作待查"
          : (entry?.actions?.[p.action] ?? (p.action ? "动作 " + p.action : "常规运行"));
    const profile = entry?.profiles?.[p.profile] ?? (p.profile ? "档位 " + p.profile : "档位未知");
    const target = displayHz(p.rate),
      warn = [];
    if (
      !entry ||
      p.scene === null ||
      (p.scene && !entry.scenes?.[p.scene]) ||
      (p.action && !entry.actions?.[p.action]) ||
      (p.profile && !entry.profiles?.[p.profile])
    )
      warn.push("词典不全，保留编号，勿套用其他版本。");
    if (!p.rate) warn.push("缺少目标帧率，无法可靠排除持续低帧。");
    if (p.rate > 12) warn.push("帧率基准来自回调估计，未确认系统刷新率。");
    let kind, metric, occurrence, lead, evidence, suggestion;
    if (p.kind === "base") {
      kind = "运行概况";
      metric = p.seconds ? "约 " + p.fps + " 帧/秒" : "样本不足 1 秒";
      occurrence = p.seconds ? "选中场景累计至少 1 秒" : "请继续运行后复测";
      lead = "未选出明显异常";
      evidence = "仅代表保留窗口及当前选择规则";
      suggestion = "如仍有体感卡顿，请在问题发生后立即复制，并说明触发操作。";
    } else {
      const stall = p.kind === "hitch",
        interrupted = stall && p.gap >= 5000;
      kind = interrupted ? "前台长中断" : stall ? "独立停顿" : "持续掉帧";
      metric = stall ? duration(C.gaps, p.gap) : (p.fps === 255 ? "至少 " : "约 ") + p.fps + " 帧/秒";
      occurrence = stall
        ? (p.hits === 7 ? "至少 " : "") +
          p.hits +
          " 次" +
          (p.compact ? " · 时距省略" : p.recent ? " · 最近 5 秒内" : " · " + band(C.ages, p.age, " 秒前"))
        : band(C.spans, p.span, " 秒") + " · 慢帧 " + pct(p.share);
      lead = C.phases[p.part];
      suggestion = advice[p.part];
      const label = p.part >= 14 ? "可用计时合计" : p.part === 13 ? "" : p.part ? "该项用时" : "";
      evidence = !label
        ? ""
        : (stall ? "" : "慢帧平均") +
          (p.part >= 14 ? "已计时合计" : "用时") +
          " " +
          duration(C.costs, p.cost);
      if (p.part === 15 && !p.cost) evidence = "无可靠的分项合计";
      if (interrupted) {
        warn.push("没有收到明确暂停信号，不能确定是程序冻结还是系统挂起。");
        suggestion =
          "先核对前后台与休眠记录，再检查线程阻塞。" + (p.part > 0 && p.part < 14 ? advice[p.part] : "");
      }
    }
    return { scene, action, profile, target, kind, metric, occurrence, lead, evidence, suggestion, warn };
  }
  function describe(v, book) {
    const entry = C.catalogEntry(book, v.release);
    const heading = entry
      ? entry.game + " · " + entry.version + " · " + entry.channel
      : "未登记构建 " + v.release;
    return {
      heading,
      demo: !!entry?.demo,
      platform: C.osNames[v.os],
      memory: C.ramNames[v.ram],
      points: v.points.map((p) => publicPoint(p, entry)),
    };
  }
  function analyze(text, book) {
    const s = C.scan(text, book),
      groups = new Map();
    let incidents = 0;
    for (const v of s.rows) {
      v.display = describe(v, book);
      v.points.forEach((p, i) => {
        if (p.kind === "base") return;
        incidents++;
        const key = [
          v.release,
          v.os,
          v.ram,
          p.scene ?? (p.recent ? "p" + p.preset : "r" + p.route),
          p.action ?? "?",
          p.profile,
          p.rate,
          p.kind,
          p.part,
        ].join("/");
        const item = v.display.points[i],
          severity =
            p.kind === "hitch"
              ? p.gap >= 5000
                ? 4
                : p.gap >= 250
                  ? 3
                  : p.gap >= 100
                    ? 2
                    : 1
              : p.share >= 75 && p.span >= 3
                ? 3
                : p.share >= 33
                  ? 2
                  : 1;
        if (!groups.has(key))
          groups.set(key, {
            key,
            release: v.release,
            heading: v.display.heading,
            platform: v.display.platform,
            memory: v.display.memory,
            scene: item.scene,
            action: item.action,
            target: item.target,
            profile: item.profile,
            kind: item.kind,
            lead: item.lead,
            severity,
            metric: item.metric,
            occurrence: item.occurrence,
            raw: p.kind === "hitch" ? p.gap : p.fps,
            count: 0,
            codes: [],
          });
        const g = groups.get(key);
        if (!g.codes.includes(v.code)) {
          g.count++;
          g.codes.push(v.code);
        }
        const val = p.kind === "hitch" ? p.gap : p.fps;
        if (
          g.severity < severity ||
          (g.severity === severity && (p.kind === "hitch" ? val > g.raw : val < g.raw))
        ) {
          g.severity = severity;
          g.metric = item.metric;
          g.kind = item.kind;
          g.occurrence = item.occurrence;
          g.raw = val;
        }
      });
    }
    const ranked = Array.from(groups.values()).sort((a, b) => b.severity - a.severity || b.count - a.count);
    return { ...s, groups: ranked, incidents };
  }
  function plain(s) {
    const lines = [
      "游戏卡顿反馈口令 · 离线解读",
      "不同摘要 " +
        s.rows.length +
        " 条，重复 " +
        s.repeat +
        " 条，损坏 " +
        s.errors.length +
        " 条，异常现场 " +
        s.incidents +
        " 处。",
      "只根据以下结构化摘要列出复现步骤、证据、未知和先做的对照。数值含分档近似。相同口令可能来自不同玩家，评论数量不能换算故障率。",
    ];
    if (s.groups.length) {
      lines.push("优先复测");
      for (const g of s.groups.slice(0, 10))
        lines.push(
          "· " +
            [
              g.heading,
              "构建 " + g.release,
              g.platform,
              g.memory,
              g.scene,
              g.action,
              g.profile,
              g.target,
              g.kind,
              g.metric,
              g.lead,
              g.count + " 个不同摘要",
            ].join(" / "),
        );
    }
    for (const [i, v] of s.rows.entries()) {
      const d = v.display;
      lines.push(
        "",
        i +
          1 +
          ". " +
          (d.demo ? "[模拟样本] " : "") +
          d.heading +
          " · 构建 " +
          v.release +
          " · " +
          d.platform +
          " · " +
          d.memory +
          " · 这条口令出现 " +
          v.copies +
          " 次",
      );
      for (const p of d.points) {
        lines.push(
          [p.scene, p.action, p.profile, p.target, p.kind, p.metric, p.occurrence]
            .filter(Boolean)
            .join(" / "),
        );
        lines.push([p.lead, p.evidence].filter(Boolean).join(" · ") + "。" + p.suggestion);
        if (p.warn.length) lines.push(p.warn.join(" "));
      }
    }
    return lines.join("\n");
  }
  return { analyze, plain, describe, publicPoint, displayHz };
});
