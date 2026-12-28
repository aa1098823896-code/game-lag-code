"use strict";
// 只在指定目录追加不可复用的构建记录。先核对本次真实产物和反馈口令，再写入对应词典。
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const C = require("../src/codec.js"),
  reserved = require("../examples/catalog.json");
function read(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
function verify(book, probe, artifact) {
  C.validateBook(book);
  const keys = Object.keys(book);
  if (keys.length !== 1) throw Error("一次只登记一个构建");
  const id = keys[0],
    entry = book[id];
  if (reserved[id] || entry.demo) throw Error("演示编号或演示数据不能用于正式登记");
  if (probe.game !== undefined && probe.game !== entry.game) throw Error("游戏名称不一致");
  if (entry.version !== probe.rootVersion || entry.version !== probe.runtimeVersion)
    throw Error("根版本、运行时版本与词典不一致");
  if (entry.artifact !== probe.artifact || entry.channel !== probe.channel)
    throw Error("产物标签或渠道不一致");
  const digest = sha(artifact);
  if (!probe.sha256 || digest !== probe.sha256) throw Error("验收时的产物和待登记文件不一致");
  const decoded = C.decode(probe.code, book);
  if (decoded.release !== +id) throw Error("实测反馈口令中的构建号不一致");
  const p = decoded.points[0],
    expected = probe.expected || {};
  if (p.kind === "base") throw Error("请在已知现场制造一次受控慢帧再登记");
  for (const k of ["scene", "action", "profile", "rate", "part"]) {
    if (typeof expected[k] !== "number" || p[k] !== expected[k]) throw Error("反馈口令未还原约定字段 " + k);
  }
  if (!entry.scenes[p.scene] || !entry.profiles[p.profile] || !entry.actions[p.action])
    throw Error("反馈口令对应条目未收录");
  return { id: Number(id), sha256: digest, book };
}
function register(dest, book, probe, artifact) {
  const record = verify(book, probe, artifact);
  fs.mkdirSync(dest, { recursive: true });
  const file = path.join(dest, record.id + ".json");
  const body = JSON.stringify(record, null, 2) + "\n";
  try {
    fs.writeFileSync(file, body, { flag: "wx" });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    if (fs.readFileSync(file, "utf8") !== body) throw Error("构建号已绑定到其他产物或词典，必须分配新号");
  }
  return file;
}
function records(dest) {
  const list = fs
    .readdirSync(dest)
    .filter((s) => /^[1-9]\d*\.json$/.test(s))
    .sort();
  const rows = [];
  for (const f of list) {
    const v = read(path.join(dest, f));
    if (
      !Number.isInteger(v.id) ||
      v.id + ".json" !== f ||
      Object.keys(v.book).length !== 1 ||
      !Object.hasOwn(v.book, v.id) ||
      reserved[v.id] ||
      v.book[v.id]?.demo ||
      !/^[a-f0-9]{64}$/.test(v.sha256)
    )
      throw Error("编号冲突 " + f);
    C.validateBook(v.book);
    rows.push(v);
  }
  return rows;
}
function merge(dest) {
  return Object.fromEntries(records(dest).map((r) => [r.id, r.book[r.id]]));
}
module.exports = { verify, register, merge, records, sha };
if (require.main === module) {
  try {
    const [dest, book, probe, artifact] = process.argv.slice(2);
    if (dest === "--merge" && book) console.log(JSON.stringify(merge(book), null, 2));
    else if (dest === "--sha256" && book) console.log(sha(book));
    else if (dest && book && probe && artifact)
      console.log("已核对并登记", register(dest, read(book), read(probe), artifact));
    else
      throw Error(
        "用法 node scripts/register.cjs 统一档案目录 单构建词典.json 回执.json 实际产物文件。合并用 --merge 统一档案目录",
      );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
