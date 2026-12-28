"use strict";
// Read from stdin only. Never inspect the system clipboard or echo raw comments.
const fs = require("node:fs");
const codec = require("../src/codec.js");
const report = require("../src/report.js");
async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log("node scripts/read.cjs [--json] [--book catalog.json] < comments.txt");
    return;
  }
  let json = false,
    file = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--json" && !json) json = true;
    else if (args[i] === "--book" && file === null && args[i + 1] && !args[i + 1].startsWith("--"))
      file = args[++i];
    else throw Error("无效或重复的参数。请用 --help 查看用法。");
  }
  const book = codec.validateBook(
    file ? JSON.parse(fs.readFileSync(file, "utf8")) : require("../examples/catalog.json"),
  );
  process.stdin.setEncoding("utf8");
  let content = "";
  for await (const chunk of process.stdin) {
    content += chunk;
    if (content.length > 262144) throw Error("超过单批大小，请分批粘贴。");
  }
  const result = report.analyze(content, book);
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(report.plain(result));
    for (const x of result.errors.slice(0, 20)) console.error("约第 " + x.at + " 个字符 · " + x.message);
    if (!result.rows.length) console.error("没有读到校验通过的反馈口令。");
  }
  if (!result.rows.length || result.errors.length) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
