# Game Lag Code · 游戏卡顿反馈口令

[中文说明](README.md) · [Download the offline reader](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/reader.html) · [Download the kit](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/game-lag-code.zip)

A player can paste a frame performance report into a comment in **17–35 characters**, including spaces. Game Lag Code runs inside the game's existing loop, keeps a bounded recent history in memory, and selects up to two incidents. It does not require a server or an account.

```text
F2WX2 Y75Y3 KP45C 0H9ZZ
```

This synthetic example records a target of 60 frames per second and two stalls in build 11372. The first happened at a harbor gate. The frame took about 142 ms, with 128 to under 136 ms in draw submission. The second happened when firing from a breakwater. The frame took about 114 ms, with about 98 ms in game logic. These observations tell a developer which tests to run next. They do not establish the root cause.

## Try a round trip

No install step or external runtime dependencies. Use Node.js 18 or newer. Run `node examples/quickstart.cjs` or try the following from the repository root.

```js
const GameLagCode = require("./dist/game-lag-code.js");
const book = require("./examples/catalog.json");
const meter = GameLagCode.create({ release: 2364, book, os: 2, ram: 1, hz: 60 });
meter.interval(128, { scene: 1, action: 1, profile: 1 }, { logic: 110 });
const code = meter.code();
console.log(code); // F1Q8G N8JT5 9X7JX
console.log(GameLagCode.decode(code, book).points);
meter.dispose();
```

For a browser, load `dist/game-lag-code.js` with a script tag. The browser global is `GameLagCode`. Existing integrations using `FrameSlip` or `dist/frameslip.js` still work. Type declarations are included in [index.d.ts](index.d.ts). Open [examples/browser.html](examples/browser.html) locally to try synthetic input, a live browser loop, or a clipboard failure. The [standalone reader](dist/reader.html) uses Simplified Chinese. Use `批量解读` to paste comments and `解读评论` to analyze. The numeric fields in `GameLagCode.decode` and `GameLagCode.scan` are language independent.

## Hook into the frame loop

1. Allocate a unique build number from 1 to 32767 in your own catalog. Skip demo numbers 2364, 11372 and 18977. Use the shape of [examples/catalog.json](examples/catalog.json). Keep the original catalog with each release. A checksum cannot tell two unrelated catalogs apart.
2. Provide the actual game target in `hz`. For an unknown target, pass 0. Set `scene`, `action` and `profile` to stable numeric IDs. Call `meter.begin(performance.now(), context)` at the start of each game frame. The next call closes the previous interval.
3. Time non-overlapping work with `meter.cost("logic", ms)` and `meter.cost("draw", ms)`. Call `meter.input(actionId, ms)` for input between two frames. A premeasured loop can use `interval` instead. Call `pause()` before changing modes, suspending the app, or leaving the foreground.
4. Call `await meter.copy({ field: textarea })` from a user gesture. The result has `copied` and `code`. If the clipboard is unavailable the supplied field becomes visible with the code selected. If no interval is complete, catch the error and prompt the player to try again. Let the player decide whether to share.
5. On the developer side, run `GameLagCode.scan(comments, book)`, load the catalog in the reader, or pipe text into `node scripts/read.cjs --book catalog.json --json`. Keep a separate catalog for each namespace. Import only catalogs you trust.

The default ring holds up to 180 active seconds or 32,768 intervals. Its typed arrays use 1,048,672 bytes. Temporary export buffers, objects and catalog data are additional. `meter.snapshot().local` retains the context around selected frames, distributions and optional observations. This data stays out of the short code. Call `meter.reset()` to start over and `meter.dispose()` to remove listeners.

## Ports and builds

- [Native C example](examples/encode.c) and [C99 / C++17 header](native/frame_code.h). Feed the encoder up to two incidents selected by your engine. Use a 36-byte buffer including the terminator. `FpPoint.rate` is the rate index, for example 6 means 60 fps.
- [Wire reference](docs/wire.en.md) and [golden vectors](test/vectors.json) for other implementations.
- `node scripts/compact.cjs catalog.json 671 > game.json` makes a numeric-only runtime book for one registered build. Keep the complete book for decoding.
- `node scripts/embed.cjs catalog.json local/reader.html` generates a private offline reader with your catalog embedded. Do not publish that file.
- `npm test` checks deterministic output, replay fixtures, corruption handling, clipboard fallback, CLI flags and catalog isolation. `npm run test:native` requires C and C++ compilers. `npm run test:types` uses an installed TypeScript compiler. Run `npm run build` to regenerate `dist` from local source.

**Limits.** Shareable codes expose coarse build, environment, timing and incident fields. Use anonymous, non-sensitive IDs. A code can be forged, duplicated or filtered by a platform. Do not use it for identity, enforcement, rewards, or estimates of population-wide failure rates. Reproduce issues and check system traces before assigning a root cause. No original comment text is included in decoded output.

[MIT License](LICENSE)
