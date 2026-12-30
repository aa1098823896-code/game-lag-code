# 游戏卡顿反馈口令接入手册

[首页](../README.md) · [反馈口令规范](protocol.md) · [复测指南](diagnosis.md)

本篇介绍游戏和打包流程。处理评论请接入 [AI（人工智能）自动解读](agent.md)。[浏览器示例](../examples/browser.html)使用模拟构建 2364。下文用 671 演示一次正式构建的配置。

## 1. 分配构建编号

全团队共用一份登记表，在 1 至 32767 中分配新编号，跳过内置示例 2364、11372、18977。同一份文件在多个渠道分发可共用记录。实包或现场定义改变时分配新编号，即使显示版本号不变。相同编号绑定发布时的文件与词典，切勿改写旧词典或调整数组顺序。

把下面这段保存为 `catalog.json`，使用 UTF-8（统一字符编码）。游戏名称在团队内保持唯一、稳定。版本跟随实包。无需区分渠道时填「通用」。请保证标签可用于内部报告，排除个人信息、凭据和外部指令。

```json
{
  "671": {
    "game": "河谷试炼",
    "version": "1.0.0",
    "channel": "网页",
    "artifact": "valley-web-r1",
    "scenes": {"0":"未标记","1":"渡口 · 开闸","2":"河谷 · 行船"},
    "profiles": {"0":"未知","1":"标准画质","2":"节能画质"},
    "actions": {"0":"常规运行","1":"拉杆","2":"转向"},
    "routes": [[1,1],[1,0],[2,2]],
    "presets": [[1,1,1,6],[1,0,1,6],[2,2,2,6]]
  }
}
```

| 字段 | 安排方法 |
|---|---|
| `scenes` 场景 | 0 至 1023。按区域和阶段分开，区分进场、游玩、结算。0 推荐留给未标记 |
| `actions` 操作 | 0 至 7。挑出最有复现价值的触发动作，0 可作常规运行 |
| `profiles` 画质 | 0 至 15。组合渲染路径、分辨率范围和画质档。动态变化宜划为稳定区间 |
| `routes` 路线 | 最多 32 个场景、操作对，供第二处停顿使用 |
| `presets` 常见现场 | 最多 32 组场景、操作、画质、目标编号。把最常用的放到前 16 项，第二处也能用 |

目标编号 6 表示每秒 60 帧，13 表示估计为每秒 60 帧。运行时的 `hz` 直接填 60。没有合适的常见组合时把两个表都写成 `[]`。相同数字在不同团队的词典里可能有不同含义，请分开解读。

### 给游戏打包一份小词典

```sh
node scripts/compact.cjs catalog.json 671 > game.json
```

`game.json` 只含本构建的数字映射、路线和预设。保留完整版 `catalog.json` 给口令解读工具。正式项目应在构建时把小词典嵌入游戏，离线页面无需请求外部文件。也可以直接用完整版采样。两种形式的采样结果一致。

## 2. 在现有循环里取样

浏览器可用 `<script src="./dist/game-lag-code.js"></script>` 加载。模块环境可用 `require("./dist/game-lag-code.js")`。下面的 `updateGame` 和 `submitFrame` 代表游戏原有函数。

```js
const book = require("./game.json");
const GameLagCode = require("./dist/game-lag-code.js");
const meter = GameLagCode.create({ release: 671, hz: 60, book });
const context = { scene: 1, action: 0, profile: 1 };

function gameFrame() {
  const t0 = performance.now();
  meter.begin(t0, context);

  updateGame();
  const t1 = performance.now();
  meter.cost("logic", t1 - t0);

  submitFrame();
  meter.cost("draw", performance.now() - t1);
}
```

- 在游戏原有帧回调入口使用同一个单调时钟。下次 `begin` 结算上一个间隔，场景也归于上一次入口。请把监测嵌进现有循环，避免另开一条循环。
- `hz` 填游戏当时真正采用的目标帧率。限帧、节电和高刷新率切换后更新 `context.hz`。填 0 时仅估计稳定的 60、90、120 节奏。低速启动且没有基准时可能识别不了持续掉帧。
- 每帧应明确动作状态。帧间输入事件可在处理完毕后调用 `meter.input(1, elapsedMs)`，它同时设置动作、累计输入耗时。若已计入逻辑时间，要从逻辑分项扣除重叠部分。持续段只保留一帧的代表动作。
- `menu: true` 标记菜单帧。出现游玩异常时优先选游玩现场。`lost: true` 标记图形上下文中断。`thermal` 和 `pressure` 只作本机记录。
- `meter.cost(name, ms)` 使用毫秒，可多次累加。允许的名称为 `input` 输入、`logic` 逻辑、`background` 背景、`draw` 绘制提交、`load` 载入与解码、`ui` 界面、`fx` 特效、`physics` 物理、`audio` 音频、`io` 存取、`script` 脚本和 `gc` 已测得的垃圾回收。并行工作不要简单相加。
- 若已有完整计时记录，直接调用 `meter.interval(间隔毫秒, 场景对象, 分项对象)`。切换这两种采样方式前先 `pause()`，避免重复计入同一帧。
- 宿主提供系统和内存时填 `os` 和 `ram` 枚举。`GameLagCode.memoryGroup(内存吉字节数)` 返回粗略内存档。缺少可靠读数时传 0 或省略。库不会自动查询设备信息。

## 3. 设置、暂停与复制

建议设置页只显示「复制反馈口令」和一行说明。**反馈口令包含版本、运行环境分档和卡顿摘要，其他人可解读，由你决定是否分享。** 如果平台限制剪贴板，直接显示只读反馈口令并允许选择。任何发送或跳转都交给玩家明确操作。

```html
<button id="copy">复制反馈口令</button>
<textarea id="manual" hidden readonly aria-label="手动复制反馈口令"></textarea>
<p id="notice" role="status"></p>
```

```js
const field = document.getElementById("manual");
const notice = document.getElementById("notice");

document.getElementById("copy").onclick = async () => {
  field.hidden = true;
  field.value = "";
  try {
    const result = await meter.copy({ field });
    notice.textContent = result.copied ? "已复制反馈口令" : "请复制已选中的反馈口令";
  } catch {
    notice.textContent = meter.status === "incomplete"
      ? "这次计时不完整，暂时无法生成反馈口令"
      : "请先运行游戏再试";
  }
};
```

- 玩家在前台打开会暂停游戏的设置面板时调用 `meter.pause(performance.now())`，保留刚发生的明显停顿。切后台、休眠、失焦或无法判断时间边界时直接 `meter.pause()`。下次 `begin` 重新开始，已完成记录仍保留。
- 默认监听浏览器可见性、页面隐藏、恢复和冻结事件。小游戏或无页面宿主传 `document: null`，自行提供生命周期信号。若宿主限制复制，使用 `meter.code()` 输出只读文本，或传入失败时会抛出错误的 `writeText` 写入函数。
- `meter.status` 变成 `incomplete` 时，采样曾遇到无效的场景或计时。接入时可以用 `onError` 定位，修正后调用 `reset()` 清空并重新采样。`dispose()` 解除监听并清空记录。退出关卡一般无需重置，以便保留上一场景的卡顿。
- 首个完整间隔之前无法生成反馈口令。优先在需要报告时才调用 `snapshot()` 或 `code()`。若已获取快照，可直接 `GameLagCode.copyCode(snapshot.code, { field })`，省去重复计算。

## 4. 控制开销

默认 32,768 帧，12 个分项，每帧固定 32 字节，加 96 字节分项暂存和 960 字节全程摘要，共 1,049,632 字节。`meter.bytes` 只计算预分配的数值数组。对象、词典、可选观测及导出临时内存另计。`capacity` 可设为 128 至 131072，`historyMs` 可设为 1000 至 180000 毫秒。保留窗口取活动时长和容量先达到的上限，最后一个完整间隔即使超长也会保留。

`meter.snapshot()` 返回三项。`code` 是玩家口令，`raw` 是编码前的选中事件，`local` 是本机报告。报告包含均值、帧间隔分位数、最慢一秒估计、覆盖帧数、最多八个持续慢段和八种独立停顿。`local.clipped` 提示容量可能提前截断历史。默认不保存到磁盘。

### 近期详情和全程摘要

- `GameLagCode.create` 从 1.2.0 起默认同时记录两者。`local.frames`、`local.ms`、帧率、分位数、最大间隔、`local.runs` 和 `local.spikes` 仍只描述近期。`local.session` 中的 `frames` 和 `activeMs` 从首次采样或最近一次重置开始累计。`spikes` 和 `runs` 各最多三项，可能仍在近期窗口内。使用 `sessionHighlights: false` 可恢复只记录近期的行为，`local.session` 为 `null`。
- `local.selected` 最多两项。若 `archived === true`，该事件至少有一部分已离开窗口，`index` 和 `local` 均为 `null`。`sequence` 是从 1 起算的全程间隔序号，慢段取末帧。严禁用空索引或取模去查新的画面、对象、分辨率或前后帧。使用摘要里的场景、动作、画质、目标和计时。
- 保持同一个采样器跨关卡存活。`pause()` 切段，`snapshot()`、`code()` 和 `copy()` 都保留记录。玩家主动重新监测时调用 `reset()`。退出或 `dispose()` 后不恢复。用[两小时模拟](../test/session.cjs)检查早期异常、滚动边界、暂停、复制和重置。

### 游戏已有逐帧记录时

只在复制时回放近期数据会漏掉早期异常。可用轻量记录器，独立数值数组共 1,088 字节，沿用游戏的逐帧记录。两种接法选一种。下面的 `book` 和 `release` 来自本次构建。

```js
const setup = { book, release, hz: 60 };
const session = GameLagCode.createSession(setup);

// 每次结算真实间隔时调用一次，和游戏保存同一份数值。
function record(ms, context, costs) {
  session.interval(ms, context, costs);
}

// 游戏控制暂停时调用 session.pause()，并在原记录里标记断点。
// 重新监测时同时清空原记录并调用 session.reset()。
function report(recent) {
  const temp = GameLagCode.create({
    ...setup, document: null, sessionSource: session,
    capacity: Math.max(128, recent.length), historyMs: 180000
  });
  try {
    for (const frame of recent) {
      if (frame.afterPause) temp.pause();
      temp.interval(frame.ms, frame.context, frame.costs);
    }
    return temp.snapshot();
  } finally {
    temp.dispose();
  }
}
```

传入同一库实例、同一构建中按时间正序排列的最近连续记录，至少一帧，最多 131,072 帧。回放和生成快照同步完成，不能重复写入 `session`。轻量记录器不绑定页面事件，宿主自行处理暂停和采样异常。传入错误构建、回放中途新增采样、重置或末帧不匹配时，导出会报错。校验无法发现任意中间缺帧。

优先提供当时已知的真实目标。若只能用 `hz: 0`，轻量记录器可能在稳定运行时学到每秒 60、90 或 120 帧。1.2.1 起，即使最初的稳定帧已滚出，仍可在保留的停顿、慢段及最后一段连续记录内恢复当时的估计。帧序号和场景范围要匹配，显式目标优先，暂停后重新学习。需要校正时导出会临时复制一次上下文数组，每个容量槽 4 字节。

缺少稳定样本或未被保留的片段仍可能没有目标信息。若游戏保有更长的连续数据，也可先回放前面的帧帮助学习，按原有断点调用 `pause()`。

如有可靠的 GPU（图形处理器）帧号，可在对应间隔结算后执行 `meter.observe("gpuMs", 12.5, frameNumber)`。`meter.sequence` 是已完成间隔的累计数，从 1 起计。异步结果必须绑定原始序号，不能拿到结果时直接填最新序号。无法确认时省略序号，只记收到时间。允许的项目和最大值见 `GameLagCode.extras`，最多保留 128 项。`debugFrames: true` 在浏览器支持时另留最近 32 个长动画帧的数值。以上旁证均不会写入反馈口令。

## 5. 原生引擎

```sh
cc -std=c99 -Inative examples/encode.c -lm -o game-lag-code-example
./game-lag-code-example
```

[头文件](../native/frame_code.h)直接接收已选出的事件。由引擎按[协议的筛选规则](protocol.md)采样、选出一至两条，再调用 `fp_encode`。输出区至少 36 字节，返回显示字符数，失败返回 0。`FP_BASE` 概况的 `span` 填样本秒数，`FP_HITCH` 停顿的 `age` 填活动秒数，`FP_SLOW` 慢段的 `share` 填百分数。`rate` 是目标编号。传入空词典指针会使用完整事件形式。

## 6. 验收、登记与解读

1. 固定版本、渠道、完整词典和最终发布包。让自动化测试在已知动作处触发受控停顿，从游戏复制接口获取口令和实际运行时版本、场景、操作、画质、帧率目标编号及计时环节。
2. 用下方命令读取 SHA-256（文件指纹），将结果和实测字段写到回执。多文件站点请使用覆盖所有发布文件的归档。
3. 在全团队共用的登记目录追加记录。自动解读脚本会直接读取目录中的历史词典。重复的相同记录允许重试，同号不同内容会被拒绝。校验只能检查输入是否一致，无法证明手填数据真实。

```sh
node scripts/register.cjs --sha256 game.zip
```

`receipt.json` 示例的两处占位值必须替换为本次文件指纹和本次复制的反馈口令。

```json
{
  "game": "河谷试炼",
  "rootVersion": "1.0.0",
  "runtimeVersion": "1.0.0",
  "channel": "网页",
  "artifact": "valley-web-r1",
  "sha256": "替换为实际文件指纹",
  "code": "替换为实际反馈口令",
  "expected": {"scene":1,"action":1,"profile":1,"rate":6,"part":2}
}
```

```sh
node scripts/register.cjs local/registry catalog.json receipt.json game.zip
node scripts/ai.cjs < comments.txt
node scripts/ai.cjs --json < comments.json
```

构建清单可自动生成 `local/registry/targets.json`，例如 `[671]`。这份清单指定本次复测的参考包。未配置时，解析器可以识别游戏和版本，并标记目标未核实。多条评论请使用数组输入。详见[自动解读说明](agent.md)。

旧版 `scripts/read.cjs`、`scripts/embed.cjs` 和离线页面仍可使用。它们的默认示例库不能判断本次复测的目标。所有包含真实词典的文件只保留在内部。
