"use strict";
// Offline agent entry. Command flags and trusted catalogs are never read from comments.
const fs = require("node:fs");
const path = require("node:path");
const { triage } = require("../src/triage.cjs");
const { merge } = require("./register.cjs");
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const defaultDir = path.resolve(__dirname, "../local/registry");

function loadOptions({ book, registry, targets, demo = false, details = false } = {}) {
  if ((demo && (book || registry || targets)) || (book && registry)) throw Error("词典来源冲突");
  if (demo) return { book: require("../examples/catalog.json"), demo, details };
  const dir = registry || defaultDir;
  const targetFile = path.join(dir, "targets.json");
  const catalog = book ? json(book) : registry || fs.existsSync(dir) ? merge(dir) : {};
  const ids = targets ? json(targets) : !book && fs.existsSync(targetFile) ? json(targetFile) : [];
  return { book: catalog, targets: ids, details };
}

function parse(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (!/^--(registry|book|targets|demo|details|json)$/.test(flag) || Object.hasOwn(options, flag.slice(2)))
      throw Error("无效或重复的参数");
    const name = flag.slice(2);
    if (["demo", "details", "json"].includes(name)) options[name] = true;
    else {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw Error("缺少配置路径");
      options[name] = args[++i];
    }
  }
  return options;
}

async function stdin(array) {
  let s = "";
  process.stdin.setEncoding("utf8");
  for await (const part of process.stdin) {
    s += part;
    if (s.length > (array ? 2097152 : 262144)) throw Error("输入太大");
  }
  if (!array) return s;
  // Suppress parser excerpts. They can contain arbitrary private text.
  let data;
  try {
    data = JSON.parse(s);
  } catch {
    throw Error("评论数组格式错误");
  }
  if (!Array.isArray(data)) throw Error("输入应为评论数组");
  return data;
}

async function run(analyze, args = process.argv.slice(2)) {
  try {
    if (args.length === 1 && args[0] === "--help") {
      console.log(
        "node scripts/ai.cjs [--registry DIR | --book FILE | --demo] [--targets FILE] [--details] [--json] < comments.txt",
      );
      return;
    }
    const options = parse(args);
    const input = await stdin(options.json);
    const result = analyze(input, options);
    console.log(JSON.stringify(result));
    if (!result.counts.unique || result.counts.damaged) process.exitCode = 2;
  } catch {
    // Neither comments nor JSON fragments from private catalogs belong in logs.
    console.error(JSON.stringify({ error: "invalid_input_or_config" }));
    process.exitCode = 1;
  }
}

const analyze = (input, options) => triage(input, loadOptions(options));
module.exports = { analyze, loadOptions, run };
if (require.main === module) run(analyze);
