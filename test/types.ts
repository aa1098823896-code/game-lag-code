import * as GameLagCode from "..";
import book = require("../examples/catalog.json");
const m = GameLagCode.create({ release: 2364, book, hz: 60, document: null });
m.interval(128, { scene: 1, action: 1, profile: 1 }, { logic: 110 });
const snapshot: GameLagCode.Snapshot = m.snapshot();
const sample = GameLagCode.decode(GameLagCode.encode(snapshot.raw, book), book);
for (const p of sample.points) {
  if (p.kind === "base") console.log(p.fps);
  else console.log(p.scene, p.action, p.part, p.cost);
}
m.observe("gpuMs", 1.5, m.sequence);
m.copy({ writeText: async (code: string) => console.log(code) });
m.dispose();
// @ts-expect-error No URLs, usernames, device strings or arbitrary fields.
m.observe("playerName", 12);
// @ts-expect-error The release identifier is required.
GameLagCode.create({ book });
