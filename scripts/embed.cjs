"use strict";
// Produce a new, standalone reader with a private catalog. Never modify dist.
const fs = require("node:fs");
const path = require("node:path");
const { reader } = require("./build.cjs");
function embed(source, destination) {
  if (!source || !destination || path.extname(destination).toLowerCase() !== ".html")
    throw Error("node scripts/embed.cjs catalog.json local/reader.html");
  const catalog = JSON.parse(fs.readFileSync(source, "utf8"));
  if (!catalog || Object.keys(catalog).length === 0) throw Error("词典为空。");
  const html = reader(catalog);
  const base = path.resolve(__dirname, "..");
  const folder = path.dirname(path.resolve(destination));
  fs.mkdirSync(folder, { recursive: true });
  const relative = path.relative(fs.realpathSync(base), fs.realpathSync(folder)).split(path.sep)[0];
  if (!["..", "local"].includes(relative) && !path.isAbsolute(relative))
    throw Error("请将内部词典放到项目外或 local 目录。");
  fs.writeFileSync(destination, html, { flag: "wx", mode: 0o600 });
  return Object.keys(catalog).length;
}
module.exports = { embed };
if (require.main === module) {
  try {
    const [source, destination, ...rest] = process.argv.slice(2);
    if (rest.length) throw Error("请仅提供词典路径和输出文件名。");
    const n = embed(source, destination);
    console.log("已生成内部口令解读工具，内含 " + n + " 个自定义构建。请勿公开此文件。");
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
