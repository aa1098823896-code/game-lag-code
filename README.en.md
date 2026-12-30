# Game Lag Code · 游戏卡顿反馈口令

[中文说明](README.md) · [Agent instructions](SKILL.md) · [Download the kit](https://github.com/aa1098823896-code/game-lag-code/releases/latest/download/game-lag-code.zip)

A player can paste a frame performance report into a comment in **17–35 characters**, including spaces. An AI agent can resolve the game and version, group matching symptoms, and select the next reproduction test without asking the player to identify their build. Game Lag Code runs inside the game's existing loop, keeps a bounded recent history in memory, and selects up to two incidents. It does not require a server or an account.

```text
F2WX2 Y75Y3 KP45C 0H9ZZ
```

This synthetic example records a target of 60 frames per second and two stalls in build 11372. The first happened at a harbor gate. The frame took about 142 ms, with 128 to under 136 ms in draw submission. The second happened when firing from a breakwater. The frame took about 114 ms, with about 98 ms in game logic. These observations tell a developer which tests to run next. They do not establish the root cause.

## Process comments with an agent

Use [SKILL.md](SKILL.md) with the full repository, or call `require("./scripts/ai.cjs").analyze(comments)` in the existing comment handler. It accepts text, an array of strings or an array of objects with a `text` property. It only processes supplied data and never signs in, polls or posts.

```sh
printf '%s\n' 'F2WX2 Y75Y3 KP45C 0H9ZZ' | node scripts/ai.cjs --demo
node scripts/ai.cjs < comments.txt
node scripts/ai.cjs --json < comments.json
```

The CLI always returns JSON. Use `--json` for array input to preserve comment boundaries. Use `--demo` only for synthetic examples. Production reads private records from `local/registry/` by default. Point `--registry` at an alternative directory, or specify a standalone catalog with `--book` and an optional reference list with `--targets`.

The first group already encodes a build ID. Give each game a stable unique name and each new package its own ID. Have the build pipeline generate `targets.json` in the registry directory from the reference manifest, for example `[671,672]`. Never guess a release from a larger ID. The agent merges matching symptoms for the same game and version across selected builds. It separates other versions, different builds of the same version and unknown IDs. Without a target list, a known build is marked `unverified`. Use `--details` for channel and artifact labels. See [agent integration](docs/agent.md) for the schema.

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

For a browser, load `dist/game-lag-code.js` with a script tag. The browser global is `GameLagCode`. Existing integrations using `FrameSlip` or `dist/frameslip.js` still work. Type declarations are included in [index.d.ts](index.d.ts). Open [examples/browser.html](examples/browser.html) locally to try synthetic input, a live browser loop, or a clipboard failure. The numeric fields in `GameLagCode.decode` and `GameLagCode.scan` are language independent.

## Hook into the frame loop

1. Allocate a unique build number from 1 to 32767 in your own catalog. Skip demo numbers 2364, 11372 and 18977. Use the shape of [examples/catalog.json](examples/catalog.json). Keep the original catalog with each release. A checksum cannot tell two unrelated catalogs apart.
2. Provide the actual game target in `hz`. For an unknown target, pass 0. Set `scene`, `action` and `profile` to stable numeric IDs. Call `meter.begin(performance.now(), context)` at the start of each game frame. The next call closes the previous interval.
3. Time non-overlapping work with `meter.cost("logic", ms)` and `meter.cost("draw", ms)`. Call `meter.input(actionId, ms)` for input between two frames. A premeasured loop can use `interval` instead. Call `pause()` before changing modes, suspending the app, or leaving the foreground.
4. Call `await meter.copy({ field: textarea })` from a user gesture. The result has `copied` and `code`. If the clipboard is unavailable the supplied field becomes visible with the code selected. If no interval is complete, catch the error and prompt the player to try again. Let the player decide whether to share.
5. Register each verified package in the shared private catalog and process comments with the agent entry point above. Use a separate catalog for each independent ID namespace.

The default ring holds up to 180 active seconds or 32,768 intervals. Since 1.2.0 the sampler also keeps up to three severe hitches and three sustained slow runs for the current play session. Its numeric buffers use 1,049,632 bytes in total, including 960 bytes for highlights. Objects, export buffers and catalog data are additional. The code still carries at most two incidents in the same 17, 23, 29 or 35 characters. A previously empty report may move to a longer existing format when an early incident survives. Earlier decoders still work.

`meter.snapshot().local` reports recent statistics, plus `local.session` for all-session highlights. An incident marked `archived: true` has no ring index or adjacent frames. Its exact age stays local. Pause and copy preserve the session. Call `meter.reset()` to start over and `meter.dispose()` to release the monitor. Reloading the game loses the history. Set `sessionHighlights: false` for window-only sampling.

If your game already owns a frame buffer, feed `GameLagCode.createSession({release, book, hz})` each completed interval while playing. Call `pause()` at suspend boundaries and `reset()` when clearing your buffer. To copy, create a temporary monitor with `sessionSource` set to this tracker and replay the latest contiguous suffix, including pauses. Read the snapshot synchronously and dispose of the temporary monitor. See the [integration guide](docs/integration.md#4-控制开销) and [two-hour test](test/session.cjs).

Starting with 1.2.1, suffix replay can recover the estimated frame target of a retained incident or the final continuous segment even when the preceding steady frames have expired. This applies to matching intervals only. Explicit targets take precedence, and estimates never cross a pause.

## Ports and builds

- [Native C example](examples/encode.c) and [C99 / C++17 header](native/frame_code.h). Feed the encoder up to two incidents selected by your engine. Use a 36-byte buffer including the terminator. `FpPoint.rate` is the rate index, for example 6 means 60 fps.
- [Wire reference](docs/wire.en.md) and [golden vectors](test/vectors.json) for other implementations.
- `node scripts/compact.cjs catalog.json 671 > game.json` makes a numeric-only runtime book for one registered build. Keep the complete book for decoding.
- `node scripts/embed.cjs catalog.json local/reader.html` generates a private offline reader with your catalog embedded. Do not publish that file.
- `npm test` checks deterministic output, replay fixtures, corruption handling, clipboard fallback, CLI flags and catalog isolation. `npm run test:native` requires C and C++ compilers. `npm run test:types` uses an installed TypeScript compiler. Run `npm run build` to regenerate `dist` from local source.

**Limits.** Shareable codes expose coarse build, environment, timing and incident fields. Use anonymous, non-sensitive IDs. A code can be forged, duplicated or filtered by a platform. Do not use it for identity, enforcement, rewards, or estimates of population-wide failure rates. Reproduce issues and check system traces before assigning a root cause. No original comment text is included in decoded output.

[MIT License](LICENSE)
