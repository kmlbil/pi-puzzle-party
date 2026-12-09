// Bağımsız doğrulama: farklı tohumlarla her seviyenin gerçek geçme oranı (iyi + zayıf oyuncu)
// Kullanım: node tools/validate.js [oyunSayısı]
"use strict";
const E = require("../src/engine.js"), LG = require("../src/levelgen.js"), S = require("./sim.js");
const L = require("./levels.json"), GAMES = +(process.argv[2] || 400);
const out = [];
for (const r of L) {
  const spec = LG.specFor(r.level, r), upg = S.upgradesFor(LG.worldOf(r.level));
  const res = {};
  for (const bot of ["greedy", "random"]) {
    const rand = E.mulberry32(31337 + r.level * 101 + (bot === "random" ? 7 : 0)); let win = 0, n = bot === "greedy" ? GAMES : GAMES >> 1;
    for (let k = 0; k < n; k++) {
      const s = E.createState(spec, { rand, upgrades: bot === "greedy" ? upg : new Array(10).fill(1) });
      while (s.moves > 0 && !E.isWon(s)) { const m = S.chooseMove(s, bot, rand); if (!m) break; E.applyMove(s, m, false); }
      if (E.isWon(s)) win++;
    }
    res[bot] = win / n;
  }
  // yükseltme yapmayan iyi oyuncu
  { const rand = E.mulberry32(4242 + r.level); let win = 0, n = GAMES >> 1;
    for (let k = 0; k < n; k++) { const s = E.createState(spec, { rand, upgrades: new Array(10).fill(1) });
      while (s.moves > 0 && !E.isWon(s)) { const m = S.chooseMove(s, "greedy", rand); if (!m) break; E.applyMove(s, m, false); }
      if (E.isWon(s)) win++; }
    res.noUpg = win / n; }
  out.push({ level: r.level, type: r.type, target: r.target, ...res });
}
require("fs").writeFileSync(__dirname + "/validation.json", JSON.stringify(out, null, 1));
const err = out.map(o => Math.abs(o.greedy - o.target));
console.log("doğrulandı:", out.length, "seviye · ortalama sapma", (100 * err.reduce((a, b) => a + b) / err.length).toFixed(1), "puan · en büyük", (100 * Math.max(...err)).toFixed(1), "puan");
