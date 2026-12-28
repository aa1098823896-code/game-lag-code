"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  cp = require("node:child_process"),
  a = require("node:assert/strict");
const C = require("../src/codec.js"),
  book = require("../examples/catalog.json");
const cases = require("./replay.cjs").run();
const src = String.raw`#include "frame_code.h"
#include <stdio.h>
int main(void){
    FpReport r;FpBook d;char out[36];
    while(scanf("%u%u%u%u%u%u",&r.release_id,&r.os,&r.ram,&r.count,&d.route_count,&d.preset_count)==6){
        if(r.count>2 || d.route_count>32 || d.preset_count>32)return 4;
        for(unsigned k=0;k<d.route_count;k++)for(unsigned j=0;j<2;j++)if(scanf("%hu",&d.routes[k][j])!=1)return 5;
        for(unsigned k=0;k<d.preset_count;k++)for(unsigned j=0;j<4;j++)if(scanf("%hu",&d.presets[k][j])!=1)return 5;
        for(unsigned k=0;k<r.count;k++){
            FpPoint *p=&r.p[k];unsigned kind=0;
            if(scanf("%u%u%u%u%u%u%lf%lf%lf%lf%lf%lf%u",&kind,&p->scene,&p->action,&p->rate,&p->profile,&p->part,&p->cost,&p->gap,&p->fps,&p->span,&p->share,&p->age,&p->hits)!=13)return 6;
            p->kind=(FpKind)kind;
        }
        if(fp_encode(&r,&d,out,35)!=0)return 7;
        if(!fp_encode(&r,&d,out,sizeof(out)))return 8;
        puts(out);
    }
    return 0;
}
`;
let s = 20261229;
const random = (n) => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return Math.floor((s * n) / 4294967296);
};
const examples = [];
for (let i = 0; i < 2500; i++) {
  const known = i % 2 === 0,
    release = known ? 2364 : 1 + random(32767);
  const gen = () => {
    const gap = random(3) ? random(320) + 1 : random(60000) + 1;
    const where = known
      ? { scene: 1 + random(3), action: 0, profile: 1, rate: 6 }
      : { scene: random(1024), action: random(8), profile: random(16), rate: 1 + random(15) };
    const q = { ...where, part: 1 + random(15), cost: random(gap) };
    return random(4)
      ? { ...q, kind: "hitch", gap, hits: known ? 1 : random(9) + 1, age: known ? random(6) : random(160) }
      : { ...q, kind: "slow", span: random(200) / 10, fps: 1 + random(240), share: random(101) };
  };
  const raw = {
    release,
    os: random(8),
    ram: random(4),
    points:
      i % 10 === 0
        ? [
            {
              kind: "base",
              scene: random(1024),
              rate: random(16),
              profile: random(16),
              seconds: i % 7,
              fps: 1 + random(250),
            },
          ]
        : Array.from({ length: 1 + random(2) }, gen),
  };
  examples.push({ raw, code: C.encode(raw, book) });
}
const all = cases.concat(examples);
const lines = all.map(({ raw }) => {
  const { release, os, ram, points } = raw,
    b = book[release] || { routes: [], presets: [] };
  return [
    release,
    os,
    ram,
    points.length,
    b.routes.length,
    b.presets.length,
    ...b.routes.flat(),
    ...b.presets.flat(),
    ...points.flatMap((p) => [
      ["base", "hitch", "slow"].indexOf(p.kind),
      p.scene,
      p.action ?? 0,
      p.rate,
      p.profile,
      p.part ?? 0,
      p.cost ?? 0,
      p.gap ?? 0,
      p.fps ?? 0,
      p.seconds ?? p.span ?? 0,
      p.share ?? 0,
      p.age ?? 0,
      p.hits ?? 0,
    ]),
  ].join(" ");
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "game-frame-"));
const header = path.resolve(__dirname, "../native"),
  input = lines.join("\n") + "\n",
  prog = path.join(tmp, "verify"),
  result = [];
try {
  const demo = path.join(tmp, "example");
  cp.execFileSync(process.env.CC || "cc", [
    "-std=c99",
    "-Wall",
    "-Wextra",
    "-Werror",
    "-I",
    header,
    path.resolve(__dirname, "../examples/encode.c"),
    "-lm",
    "-o",
    demo,
  ]);
  a.equal(cp.execFileSync(demo, [], { encoding: "utf8" }).trim(), "F1Q8G N8JT5 9X7JX");
  for (const kind of ["c99", "c++17"]) {
    const file = path.join(tmp, kind === "c99" ? "case.c" : "case.cpp");
    fs.writeFileSync(file, src);
    const compiler = kind === "c99" ? process.env.CC || "cc" : process.env.CXX || "c++";
    cp.execFileSync(compiler, [
      "-std=" + kind,
      "-Wall",
      "-Wextra",
      "-Werror",
      "-O2",
      "-I",
      header,
      file,
      "-o",
      prog,
      "-lm",
    ]);
    const codes = cp.execFileSync(prog, [], { input, encoding: "utf8" }).trim().split("\n");
    a.equal(codes.length, all.length);
    codes.forEach((c, i) => a.equal(c, all[i].code, kind + " " + i + " " + c + " " + all[i].code));
    result.push({
      language: kind,
      compiler,
      bytesIdentical: codes.length,
      syntheticScenarios: cases.length,
      generated: 2500,
    });
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(result);
