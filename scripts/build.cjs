"use strict";
// All inputs are local. --check compares byte for byte without rewriting dist.
const fs = require("node:fs");
const path = require("node:path");
const { gzipSync } = require("node:zlib");
const { version } = require("../package.json");
const codec = require("../src/codec.js");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n?/g, "\n");
const check = process.argv.includes("--check");
const banner = "/*! Game Lag Code " + version + " · 游戏卡顿反馈口令 | MIT | github.com/aa1098823896-code/game-lag-code */\n";
const source = (name) => read("src/" + name + ".js");
function emit(name, contents) {
  const dest = path.join(root, "dist", name);
  if (check) {
    if (!fs.existsSync(dest) || fs.readFileSync(dest, "utf8") !== contents)
      throw Error("Generated file is out of date. Run npm run build for " + name);
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, contents);
  }
  console.log(
    name + "  " + Buffer.byteLength(contents) + " B  gzip " + gzipSync(contents, { level: 9 }).length + " B",
  );
}
// Enclose each CommonJS implementation in its own lexical scope. No eval or external imports.
function bundle() {
  const modules = ["codec", "sampler", "runtime"];
  const output = [banner, '(function (root) {\n"use strict";\nconst library=Object.create(null);\n'];
  for (const name of modules) {
    output.push(
      "(function(module,require){\n",
      source(name),
      '\nlibrary["./' + name + '.js"]=module.exports;\n})({exports:{}},key=>library[key]);\n',
    );
  }
  output.push(
    'const sdk=Object.freeze({...library["./runtime.js"],...library["./codec.js"],version:"' +
      version +
      '"});\n',
    'if(typeof module==="object"&&module.exports)module.exports=sdk;\nelse root.GameLagCode=root.FrameSlip=sdk;\n',
    '})(typeof globalThis!=="undefined"?globalThis:this);\n',
  );
  return output.join("");
}
function literal(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
function fill(template, entries) {
  let html = read(template);
  for (const [key, value] of Object.entries(entries)) {
    const marker = "/*" + key + "*/";
    if (html.split(marker).length !== 2) throw Error("Expected exactly one " + marker);
    html = html.replace(marker, () => value);
  }
  return html;
}
function reader(extra) {
  const catalog = codec.validateBook(JSON.parse(read("examples/catalog.json")));
  if (extra) {
    codec.validateBook(extra);
    for (const [id, entry] of Object.entries(extra)) {
      if (catalog[id]) throw Error("构建编号与内置示例冲突。请使用新编号 " + id);
      catalog[id] = entry;
    }
  }
  const samples = require("../test/replay.cjs")
    .run()
    .map(({ id, label, code }) => ({ id, label, code }));
  const copy = require("../src/runtime.js").copyCode.toString();
  return fill("web/reader.html", {
    ENCODER: banner + source("codec"),
    READER: source("report"),
    HOST: "window.GameLagCode=((C)=>({copyCode:" + copy + "}))(FrameCode);",
    UI:
      read("web/app.js") +
      (extra
        ? '\ndocument.title="游戏卡顿反馈口令 · 内部版";document.getElementById("tabBatch").click();document.getElementById("input").focus();'
        : ""),
    MODE: extra ? "内部词典" : "仅本机处理",
    BOOK: literal(catalog),
    SAMPLES: literal(samples),
  });
}
module.exports = { reader, bundle };
if (require.main === module) {
  const sdk = bundle();
  emit("game-lag-code.js", sdk);
  emit("frameslip.js", sdk); // Public path used by 1.0.0 games.
  emit("reader.html", reader());
}
