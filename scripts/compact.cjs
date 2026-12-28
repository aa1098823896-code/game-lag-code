"use strict";
// Create a small, numeric-only catalog for one game build.
// Numeric codes are public. Keep the descriptive catalog for the reader.
const fs = require("node:fs");
const codec = require("../src/codec.js");
function compact(catalog, id) {
  codec.validateBook(catalog);
  if (!Number.isInteger(id) || id < 1 || id > 32767 || !codec.catalogEntry(catalog, id))
    throw Error("未找到该构建，请检查词典和构建编号。");
  const entry = catalog[id];
  const flags = (values) => Object.fromEntries(Object.keys(values).map((key) => [key, 1]));
  return {
    [id]: {
      scenes: flags(entry.scenes),
      profiles: flags(entry.profiles),
      actions: flags(entry.actions),
      routes: entry.routes.map((pair) => pair.slice()),
      presets: (entry.presets || []).map((tuple) => tuple.slice()),
    },
  };
}
module.exports = { compact };
if (require.main === module) {
  try {
    const [path, id, ...extra] = process.argv.slice(2);
    if (!path || !id || extra.length || !/^[1-9]\d*$/.test(id))
      throw Error("node scripts/compact.cjs catalog.json 2364 > game.json");
    console.log(JSON.stringify(compact(JSON.parse(fs.readFileSync(path, "utf8")), Number(id))));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
