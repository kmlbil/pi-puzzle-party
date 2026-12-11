// Matematik Kulesi zorluk kalibrasyonu (ana seviyelerle aynı yöntem, oyunla aynı motor)
//   Dizi uzunluğu sabit (kat k → k+2 basamak); hamle = "diziyi bitirmek için gereken net hamle" dağılımının p kantili
//   Yıldız: kalan hamle eşikleri, iyi oyuncunun p·STAR2 / p·STAR3 olasılıkla ulaştığı yerde
//   Ardından farklı tohumlarla bağımsız doğrulama (iyi bot, yükseltmesiz iyi bot, zayıf bot)
// Kullanım: node tools/calibrate-tower.js          -> tools/tower.json
"use strict";
const fs = require("fs"), path = require("path");
const E = require("../src/engine.js");
const LG = require("../src/levelgen.js");
const S = require("./sim.js");

const GAMES = 1500, CHECK = 1000;
const STAR2 = 0.5, STAR3 = 0.2;
const MOVE_RANGE = [6, 40];
const TARGET = [0.92, 0.85, 0.77, 0.69, 0.60];          // kat 1 → 5

const lower = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];

function calibrateFloor(k) {
  const p = TARGET[k - 1], world = LG.worldOf(LG.towerUnlockLevel(k)), upg = S.upgradesFor(world);
  const spec = LG.towerSpec(k, { moves: 80 }), rand = E.mulberry32(900001 + k * 7919), need = [];
  for (let g = 0; g < GAMES; g++) need.push(S.playSpec(spec, "greedy", rand, upg, "objective").need);
  need.sort((a, b) => a - b);
  const m = lower(need, p);
  const moves = Math.max(MOVE_RANGE[0], Math.min(MOVE_RANGE[1], isFinite(m) ? m : MOVE_RANGE[1]));
  const m2 = Math.max(1, moves - lower(need, p * STAR2));
  const m3 = Math.max(m2 + 1, moves - lower(need, p * STAR3));
  return { floor: k, digits: LG.towerDigits(k), target: p, moves, m2, m3, median: need[need.length >> 1] };
}

function validateFloor(rec) {
  const k = rec.floor, spec = LG.towerSpec(k, rec), upg = S.upgradesFor(LG.worldOf(LG.towerUnlockLevel(k)));
  const run = (bot, up, seed, n) => {
    const rand = E.mulberry32(seed); let win = 0, st3 = 0;
    for (let g = 0; g < n; g++) {
      const s = E.createState(spec, { rand, upgrades: up });
      while (s.moves > 0 && !E.isWon(s)) { const m = S.chooseMove(s, bot, rand); if (!m) break; E.applyMove(s, m, false); }
      if (E.isWon(s)) { win++; if (E.starsFor(s) === 3) st3++; }
    }
    return { win: win / n, st3: st3 / n };
  };
  const g = run("greedy", upg, 31337 + k * 101, CHECK);
  return { greedy: +g.win.toFixed(3), star3: +g.st3.toFixed(3),
    noUpg: +run("greedy", new Array(10).fill(1), 4242 + k, CHECK >> 1).win.toFixed(3),
    random: +run("random", new Array(10).fill(1), 777 + k, CHECK >> 1).win.toFixed(3) };
}

if (require.main === module) {
  const out = [];
  for (let k = 1; k <= LG.TOWER_OPEN; k++) {
    const rec = calibrateFloor(k), v = validateFloor(rec);
    out.push(rec);
    console.log(`kat ${k}: ${rec.digits} basamak · ${rec.moves} hamle (medyan ihtiyaç ${rec.median}) · ★★ ≥${rec.m2} ★★★ ≥${rec.m3} kalan` +
      ` | hedef %${Math.round(100 * rec.target)} → doğrulama iyi %${(100 * v.greedy).toFixed(1)} · 3★ %${(100 * v.star3).toFixed(1)}` +
      ` · yükseltmesiz %${(100 * v.noUpg).toFixed(1)} · zayıf %${(100 * v.random).toFixed(1)}`);
    rec.check = v;
  }
  fs.writeFileSync(path.join(__dirname, "tower.json"), JSON.stringify(out, null, 1));
  console.log("tower.json:", out.length, "kat");
}
module.exports = { TARGET, calibrateFloor, validateFloor };
