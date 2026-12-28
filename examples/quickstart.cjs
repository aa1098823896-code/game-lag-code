"use strict";
const GameLagCode = require("../dist/game-lag-code.js");
const book = require("./catalog.json");
const meter = GameLagCode.create({ release: 2364, book, os: 2, ram: 1, hz: 60 });
meter.interval(128, { scene: 1, action: 1, profile: 1 }, { logic: 110 });
const code = meter.code();
console.log(code);
meter.dispose();
