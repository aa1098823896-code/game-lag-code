# 游戏卡顿反馈口令

[English guide](README.en.md) · [下载离线口令解读工具](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/reader.html) · [下载完整工具包](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/game-lag-code.zip) · [接入手册](docs/integration.md) · [反馈口令格式](docs/protocol.md)

**游戏卡了？把反馈口令贴到评论区，开发者就能看到哪里卡、卡了多久。**

每条反馈口令含空格共 17 至 35 个字符，最多记录两处卡顿。游戏在本机生成反馈口令，无需服务器，由玩家决定是否分享。

```text
F2WX2 Y75Y3 KP45C 0H9ZZ
```

这 23 个字符来自模拟游戏「港湾演习」的同一次游玩。离线口令解读工具可以还原两处不同的停顿。

| 触发位置 | 帧间隔 | 计时证据 | 第一步怎么查 |
|---|---:|---|---|
| 码头入口 · 开闸 | 约 142 毫秒 | 绘制提交占 128 至不足 136 毫秒 | 固定镜头，分别降低分辨率和合并绘制，核对提交中的等待 |
| 防波堤 · 发射 | 约 114 毫秒 | 游戏逻辑约 98 毫秒 | 固定发射动作，分开测状态更新、对象遍历和规则计算 |

两处都发生在最近 5 秒内，目标每秒 60 帧。反馈口令还带有构建编号、系统与内存档、画质档。读数经过分档，足以安排下一次对照实验。根因还要靠复现确认。

![游戏卡顿反馈口令解读工具，左侧复制反馈口令，右侧展示两处停顿的场景、时间和排查建议](docs/reader.png)

## 先试一次

1. 下载 [reader.html（离线口令解读工具）](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/reader.html)，用浏览器打开，无需安装或联网。
2. 点「批量解读」，粘贴上面的口令，或点「试一批示例」。相同的口令会合并，损坏的片段会单独标出。
3. 点「复制中文报告」，把复测线索交给同事或 AI（人工智能）。也可保存 JSON（结构化数据）。两种导出都省去评论原文。
4. 想体验玩家一侧，解压[完整工具包](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/game-lag-code.zip)，打开 `examples/browser.html`。复制按钮只写反馈口令，剪贴板权限不足时可手动选择。

## 为什么能这么短

| 含空格长度 | 装下的内容 |
|---:|---|
| 17 字符 | 代表场景的帧率概况，或一次符合预设的近期停顿 |
| 23 字符 | 一个完整事件，或两处符合预设的近期停顿 |
| 29 字符 | 一个完整事件和一处共用画质、帧率目标的停顿 |
| 35 字符 | 两个各自完整的事件，包括跨档位、跨目标或两段持续掉帧 |

每五位用一个普通空格分组。输出只含大写辅音字母、数字和空格，避开容易混淆的字母，不附带网址、文案或反馈口令说明。平台仍可能误判，建议保留截图反馈入口。

[45 组模拟回放](test/replay.cjs)中，26 组生成 17 字符，14 组生成 23 字符，3 组生成 29 字符，2 组生成 35 字符。样本专门覆盖边界条件，真实分布取决于游戏和词典。

## 最小接入

在项目根目录运行 `node examples/quickstart.cjs`，使用 Node.js（脚本运行环境）即可验证。无第三方运行依赖。

```js
const GameLagCode = require("./dist/game-lag-code.js");
const book = require("./examples/catalog.json");
const meter = GameLagCode.create({ release: 2364, book, os: 2, ram: 1, hz: 60 });

meter.interval(128, { scene: 1, action: 1, profile: 1 }, { logic: 110 });
console.log(meter.code()); // F1Q8G N8JT5 9X7JX
meter.dispose();
```

示例把已知间隔喂给采样器。实机请在游戏的每帧入口调用 `begin`，用 `cost` 记录互不重叠的分项，暂停时调用 `pause`。浏览器直接引入 `dist/game-lag-code.js` 即可使用全局对象 `GameLagCode`。项目附带 TypeScript（类型声明）支持。旧版 `FrameSlip` 接口和 `dist/frameslip.js` 文件名仍可使用。

- [接入手册](docs/integration.md)讲解真实帧循环、复制降级、精简词典、构建登记和验收。
- [原生编码示例](examples/encode.c)适用于 C99 与 C++17（原生编程语言标准）。[单头文件](native/frame_code.h)负责编码，采样和事件选择由引擎完成。
- [反馈口令规范](docs/protocol.md)与[固定向量](test/vectors.json)可用于移植其他语言。
- [排查流程](docs/diagnosis.md)给出误判边界、复测清单和设计依据。

## 隐私与误差

- 库不发请求，不读取剪贴板，不收集账号、设备编号、精确机型、网址或自由文本。系统和内存档由接入方提供，留空即为未知。手动分享前请告知玩家反馈口令可被公开解读。
- 内存里的帧历史、周边帧与可选硬件读数留在本机。默认保留最近 180 秒的活动记录，最多 32,768 帧。窗口滚出、崩溃或页面关闭后可能丢失。
- 校验用于发现复制错误。任何人都能构造合法口令。请勿用它确认身份、发奖、处罚或估算故障率。
- 场景和操作名称依赖**发布时对应的词典**。请为每个构建分配新编号，私下保存完整词典。缺少词典时仍能读取计时，未解析的场景会标记为未知。

## 开发与验证

建议使用 Node.js 18 或更高版本。仓库已包含可直接使用的 `dist` 文件，无需安装依赖。

```sh
npm test
npm run test:native
npm run bench
npm run build
npm run check
```

`npm test` 会比对预构建文件并跑回放、随机往返、残缺口令识别、复制、命令行及词典测试。原生测试需要支持 C99 和 C++17 的编译器。已安装 TypeScript 时可再跑 `npm run test:types`。修改源码后运行 `npm run build` 并提交更新后的 `dist`。

[MIT（麻省理工学院开源许可证）](LICENSE) · 欢迎提交最小可复现的合成样本。请勿在公开问题中粘贴玩家原始评论或内部词典。
