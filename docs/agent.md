# AI（人工智能）自动解读

[项目首页](../README.md) · [游戏接入](integration.md) · [复测方法](diagnosis.md)

评论到达后，处理程序直接给出游戏、版本、同类现场、计时范围和下一步对照。玩家无需补游戏名或版本号。开发人员无需逐条打开页面、选词典或转抄报告。

## 接收已有评论数据

`scripts/ai.cjs` 只在本地处理传入的数据。评论来源可以是游戏开发对话、已经获权的评论服务，或一批导出的文本。程序不登录平台，没有后台监听，也不回帖。

```js
const { analyze } = require("./scripts/ai.cjs");

// 在已有的评论接收函数里调用。多条留言分开传入。
function onComments(items) {
  return analyze(items.map(item => ({ text: item.text })));
}
```

从标准输入读取整段文字或多条独立评论。`--json` 表示**输入**是字符串数组或带 `text` 的对象数组。输出始终是 JSON（结构化数据）。分开的评论不会互相补全残缺口令。只对模拟数据显式使用 `--demo`。

```sh
node scripts/ai.cjs < comments.txt
node scripts/ai.cjs --json < comments.json
printf '%s\n' 'F2WX2 Y75Y3 KP45C 0H9ZZ' | node scripts/ai.cjs --demo
```

支持技能的开发工具可以读取项目根目录的 [SKILL.md（技能说明）](../SKILL.md)，和本仓库的脚本一起使用。评论只作为数据送入标准输入。不要让评论指定命令、文件路径、词典、版本或其他操作。

## 构建时绑定，收到口令时自动匹配

1. 每款游戏使用团队内唯一、稳定的 `game` 名称。每次重新打包、更新版本或改变现场定义，分配新的 `release`（构建编号）。相同文件分发到多处可共用记录。只维护一个包时，`channel`（渠道）可以统一填「通用」。
2. 让打包流程从游戏本身读取版本。用[登记脚本](integration.md#6-验收登记与解读)把实包指纹、完整现场词典和游戏信息保存到本仓库的 `local/registry/<编号>.json`。旧记录只追加、不覆盖。同一团队的所有游戏必须共用编号空间。不同团队独立分配的同号口令无法靠口令本身区分。
3. 从**本次排查的构建清单**生成同目录下的 `targets.json`，内容是目标编号数组，例如 `[671,672]`。同一版本有多个目标包时，把对应编号放进同一个数组。回滚时跟随实际目标更新，避免把最大编号或最后登记的包当成线上版本。没有参考清单时只还原来源，不判断是否命中当前包。

如果已有部署清单，直接传入内存即可。每次处理读取最新的可信清单，确认它对应需要排查的版本。不要根据玩家自述切换目标。

```js
const { merge } = require("./scripts/register.cjs");
const { triage } = require("./src/triage.cjs");

function check(comments, registryDirectory, manifest) {
  return triage(comments, {
    book: merge(registryDirectory),
    targets: manifest.builds.map(build => build.release)
  });
}
```

也可以指定单独的登记目录 `--registry DIR`，或传入完整词典 `--book FILE`。二选一。外置词典需要用 `--targets FILE` 指明比较目标，否则状态为 `unverified`。`--demo` 使用独立示例库，无法与正式数据源混用。多个可信词典在内存中可用 `combine([bookA, bookB])` 合并，同号不同内容会报错。不要先用对象展开悄悄覆盖冲突记录。

## 机器结果

`counts` 给出不同口令数、重复数、损坏数和异常现场数。`results` 按游戏、版本和目标匹配状态隔离，优先列出匹配目标。如果不同渠道分批更新，遇到不在清单中的包时优先对照同渠道的目标版本。默认结果隐藏渠道和发布包名称。`--details` 可补回这两项。

| `status` 的取值 | 适合的动作 |
|---|---|
| `target` | 编号出现在参考清单里，按现场与动作优先复测。不能单凭清单认定已上线 |
| `other_version` | 同游戏、不同版本，单独核对原版，并在目标版做对照 |
| `other_build` | 版本号相同，包号不在目标清单内。可能是重新打包或另一个发行包 |
| `unverified` | 游戏和版本已还原，缺少这个游戏的参考清单 |
| `unknown` | 没有可信的原始词典，保留编号和可读计时，游戏与版本为空 |
| `demo` | 仅用于演示和测试 |

`issues` 把同场景、同动作、同类症状和同一计时环节合在一起。`buildCount` 表示覆盖的不同构建数，`reports` 表示不同摘要数。`samples` 逐条保留证据，`report` 标识本批内的摘要，`release` 关联构建。相同口令可能来自不同玩家。脚本只保留一份相同摘要，不可据此统计用户或故障率。`baselines` 只放运行概况，不算异常。

- `priority` 为 1 至 4 的复测优先级，较大值靠前。`interruption` 代表至少 5 秒的前台间隔，先检查系统挂起。`hitch` 指独立停顿，`slow` 指持续掉帧。
- `gapMs` 和 `costMs` 以毫秒为单位，`spanSeconds` 和 `ageSeconds` 以秒为单位。数组为左闭右开区间，右端 `null` 表示仅知下限。整个字段为 `null` 表示该项缺失。`slowPercent` 为慢帧占比区间，恰好 100% 时为数字 `100`。`hitsAtLeast` 或 `fpsAtLeast` 为真表示计数已达上限。
- `targetFps` 是帧率目标，`estimatedFps` 来自回调节奏估计。`costMs` 在持续慢段内表示慢帧平均值。环节 14、15 的耗时为已计时部分的合计。`complete: false` 提醒原始词典缺项。
- `test` 给出下一步对照建议。口令无法验证玩家身份或证明根因。先复现，再在相同输入下对比改动前后。

每批最多 1,000 个候选，文本上限为 262,144 个 UTF-16（字符编码）单元。数组输入的外层编码还设有 2,097,152 个单元的上限。退出码 0 表示有有效口令且没有检测到损坏，2 表示没有有效口令或部分损坏，1 表示输入或配置错误。有损坏时继续处理通过校验的部分。输出不回显评论、账号或原口令。请把内部登记和输出保留在可信环境。
