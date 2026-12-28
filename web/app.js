"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    C = window.FrameCode,
    R = window.FrameRead;
  let book = C.validateBook(initialBook),
    demoResult,
    batchResult,
    timer,
    exampleMode = false;
  const dictLabel = () => {
    $("booksize").textContent = "第一版 · 已载入 " + Object.keys(book).length + " 个构建";
  };
  dictLabel();
  function say(s) {
    $("toast").textContent = s;
    $("toast").hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => ($("toast").hidden = true), 4000);
  }
  function el(tag, text = "", cl = "") {
    const x = document.createElement(tag);
    x.textContent = text;
    if (cl) x.className = cl;
    return x;
  }
  function renderPoint(z) {
    const e = el("div", "", "point"),
      line = el("div", "", "row");
    line.append(el("h3", z.scene), el("div", z.metric, "big"));
    e.append(line);
    e.append(
      el("div", [z.action, z.profile, z.target].filter(Boolean).join(" · "), "meta"),
      el("div", z.kind + " · " + z.occurrence, "meta"),
    );
    const block = el("div", "", "evidence");
    block.append(el("strong", z.lead));
    if (z.evidence) block.append(el("span", z.evidence));
    e.append(block, el("p", z.suggestion, "recommend"));
    for (const warn of z.warn) e.append(el("p", warn, "warn"));
    return e;
  }
  function renderReport(v) {
    const root = el("div"),
      d = v.display;
    const entry = book[v.release];
    root.append(el("div", entry?.game || d.heading, "heading"));
    if (entry) root.append(el("div", entry.version + " · " + entry.channel, "subline"));
    root.append(el("div", "构建 " + v.release + " · " + d.platform + " · " + d.memory, "subline"));
    for (const item of d.points) root.append(renderPoint(item));
    return root;
  }
  function show(id) {
    const sample = samples.find((t) => t.id === id) || samples[0];
    $("sample").value = sample.id;
    const code = sample.code;
    const parsed = R.analyze(code, book);
    demoResult = parsed;
    const v = parsed.rows[0];
    $("size").textContent = code.length + " 个字符 · 含空格";
    $("sampleCode").textContent = code;
    $("reading").replaceChildren(renderReport(v));
    const info = [
      "没有选出需要单独记录的停顿或持续掉帧。仅返回代表场景的帧率概况。目标未知或样本过短时，不能据此判断游戏流畅。",
      "保存最需要先查的一处，带上操作、画质、目标和分项计时。连续低帧率会另记片段时长和慢帧占比。",
      "两处共用画质和帧率目标。第二处按版本词典还原场景和操作，保留独立耗时，省略发生时距。",
      "两处的档位、类型或现场信息不能安全共用。分别记录各自的条件，避免把一次降档前后的数据混在一起。",
    ];
    if (v.points[0].recent)
      info[v.type] =
        v.type === 0
          ? "最近 5 秒内的一次停顿命中了已登记的常用现场。场景、操作、画质和目标帧率共用一个编号。"
          : "最近 5 秒内有两处停顿。词典还原了每处的场景和动作，反馈口令保留了两次计时。";
    $("why").textContent = info[v.type];
    for (const button of $("lengths").querySelectorAll("button"))
      button.setAttribute(
        "aria-pressed",
        String(button.firstElementChild.textContent.startsWith(code.length + " ")),
      );
  }
  function manual(text) {
    $("manual").hidden = false;
    const f = $("picked");
    f.value = text;
    f.focus();
    f.select();
    f.setSelectionRange(0, text.length);
    f.scrollIntoView({ block: "nearest" });
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      say("已复制中文报告，未包含评论原文");
    } catch {
      manual(text);
    }
  }
  function hideManual() {
    $("manual").hidden = true;
    $("picked").value = "";
  }
  $("done").onclick = hideManual;
  $("copyCode").onclick = async () => {
    const res = await GameLagCode.copyCode($("sampleCode").textContent);
    if (res.copied) say("反馈口令已复制 · " + res.code.length + " 个字符");
    else manual(res.code);
  };
  $("copySample").onclick = () => copyText(R.plain(demoResult));
  for (const item of samples) {
    const opt = el("option", item.label);
    opt.value = item.id;
    $("sample").append(opt);
  }
  $("sample").onchange = (e) => show(e.target.value);
  $("lengths").onclick = (e) => {
    const btn = e.target.closest("button");
    if (btn) show(btn.dataset.id);
  };
  function tab(demo) {
    $("demo").hidden = !demo;
    $("batch").hidden = demo;
    hideManual();
    $("tabDemo").setAttribute("aria-pressed", String(demo));
    $("tabBatch").setAttribute("aria-pressed", String(!demo));
  }
  $("tabDemo").onclick = () => tab(true);
  $("tabBatch").onclick = () => tab(false);
  function reset() {
    batchResult = null;
    $("results").hidden = true;
    $("rank").replaceChildren();
    $("details").replaceChildren();
    $("faults").replaceChildren();
    $("stats").replaceChildren();
    $("status").textContent = "";
    hideManual();
  }
  function chunked(target, list, render, empty) {
    target.replaceChildren();
    if (!list.length) {
      target.append(el("p", empty, "empty"));
      return;
    }
    let i = 0;
    const next = el("button", "再显示 20 条", "more");
    function add() {
      next.remove();
      const end = Math.min(list.length, i + 20);
      while (i < end) {
        target.append(render(list[i], i));
        i++;
      }
      if (i < list.length) {
        next.textContent = "再显示 " + Math.min(20, list.length - i) + " 条 · 剩余 " + (list.length - i);
        target.append(next);
      }
    }
    next.onclick = add;
    add();
  }
  function group(g, i) {
    const e = el("div", "", "group"),
      q = el("div", "", "line");
    q.style.flexWrap = "wrap";
    q.append(
      el("strong", i + 1 + ". " + g.scene + " · " + g.action),
      el("span", g.count + " 个不同摘要", "badge"),
    );
    e.append(
      q,
      el("p", [g.heading, "构建 " + g.release, g.platform, g.memory].join(" · "), "wraptext"),
      el("p", [g.profile, g.target].join(" · ")),
      el("div", g.kind + " · " + g.metric + " · " + g.lead, "codehint"),
    );
    return e;
  }
  function one(v, i) {
    const row = el("details", "", "detail"),
      sum = el(
        "summary",
        (v.display.demo ? "[模拟] " : "") + (i + 1) + ". " + v.display.points[0].scene + " ",
      );
    sum.append(el("span", "出现 " + v.copies + " 次"));
    row.append(sum, el("div", v.code, "mono codehint"), renderReport(v));
    row.open = i === 0;
    return row;
  }
  function read() {
    reset();
    if (!$("input").value.trim()) {
      $("status").textContent = "请粘贴评论，或点击“试一批示例”。";
      return;
    }
    try {
      const s = R.analyze($("input").value, book);
      batchResult = s;
      $("results").hidden = false;
      $("status").textContent =
        (s.rows.some((v) => v.display.demo) ? "含模拟构建。" : "") +
        (s.rows.length
          ? "本机解读完成。相同反馈口令已合并，数量仅供安排复测。"
          : "未找到校验通过的反馈口令，请检查是否复制完整。");
      for (const [n, t] of [
        [s.rows.length, "不同摘要"],
        [s.repeat, "重复"],
        [s.errors.length, "损坏"],
        [s.incidents, "异常现场"],
      ]) {
        const v = el("div", "", "tiny");
        v.append(el("b", n), el("span", t));
        $("stats").append(v);
      }
      for (const er of s.errors.slice(0, 8))
        $("faults").append(el("div", "约第 " + er.at + " 个字符 · " + er.message));
      if (s.errors.length > 8)
        $("faults").append(el("div", "另有 " + (s.errors.length - 8) + " 项，请分批查看。"));

      if (s.rows.some((v) => !v.known))
        $("faults").append(el("div", "有未登记的构建。请载入对应的原始版本词典，不能用相近版本代替。"));
      $("copySummary").disabled = $("export").disabled = !s.rows.length;
      chunked($("rank"), s.groups, group, "没有可分组的异常场景。");
      chunked($("details"), s.rows, one, "没有校验通过的反馈口令。");
    } catch (e) {
      $("status").textContent = e.message;
    }
  }
  $("input").oninput = () => {
    exampleMode = false;
    reset();
  };
  $("read").onclick = read;
  $("clear").onclick = () => {
    $("input").value = "";
    exampleMode = false;
    reset();
    $("input").focus();
  };
  $("fill").onclick = () => {
    if ($("input").value.trim() && !exampleMode) {
      say("评论区有内容。请先保留原文并清空，再试样例。");
      return;
    }
    const c = (id) => samples.find((x) => x.id === id).code;
    $("input").value = [
      "开闸时停了一下 " + c("duel"),
      "跟拍有点卡 " + c("rhythm").toLowerCase(),
      "再贴一次 " + c("duel").replaceAll(" ", "-"),
      "海边有点卡 " + c("split"),
      "少复制了末尾 " + c("sample").slice(0, -3),
    ].join("\n");
    exampleMode = true;
    read();
  };
  $("copySummary").onclick = () => {
    if (batchResult) copyText(R.plain(batchResult));
  };
  $("export").onclick = () => {
    if (!batchResult) return;
    const link = el("a"),
      blob = new Blob([JSON.stringify(batchResult, null, 2)], { type: "application/json" });
    link.download = "game-lag-code.json";
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
  $("dict").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 8 * 1024 * 1024) throw Error("本机词典请按项目分批载入，每份不超过 8 兆字节");
      const a = C.validateBook(JSON.parse(await file.text()));
      for (const [k, v] of Object.entries(a))
        if (book[k] && JSON.stringify(book[k]) !== JSON.stringify(v))
          throw Error("构建 " + k + " 已有不同的词典，拒绝覆盖");
      book = { ...book, ...a };
      dictLabel();
      show($("sample").value);
      if (!$("batch").hidden && $("input").value.trim()) read();
      say("已在本窗口载入词典");
    } catch (err) {
      say("无法载入。" + err.message);
    }
    e.target.value = "";
  };
  show("duel");
})();
