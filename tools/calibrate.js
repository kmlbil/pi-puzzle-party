// Pi Puzzle Party — zorluk kalibrasyonu (oyunla aynı motor)
// Her seviye için hedef geçme oranı p (iyi oyuncu botu) belirlenir:
//   puan seviyeleri  : hamle sabit, hedef puan = skor dağılımının (1-p) kantili
//   topla/buz        : miktar sabit, hamle = "hedefe ulaşmak için gereken net hamle" dağılımının p kantili
// Yıldızlar: puan seviyesinde ek puan, diğerlerinde kalan hamle eşiği (p*STAR2, p*STAR3 olasılıkla)
// Kullanım: node tools/calibrate.js [parça] [parçaSayısı]   (parçalar paralel çalıştırılabilir)
//           node tools/calibrate.js merge [parçaSayısı]      -> tools/levels.json
"use strict";
const fs = require("fs"), path = require("path");
const E = require("../src/engine.js");
const LG = require("../src/levelgen.js");
const S = require("./sim.js");

const GAMES = 1500;
const STAR2 = 0.5, STAR3 = 0.2;
const MOVE_RANGE = [14, 30];            // topla/buz seviyelerinde hamle bu aralıkta kalsın

function targetPass(l) {
  const w = LG.worldOf(l), pos = LG.posOf(l);
  if (w === LG.WORLD_COUNT) return [0.22, 0.19, 0.16, 0.13, 0.11, 0.08, 0.03][pos - 1];   // Yokluk Kapısı
  if (w === 1 && pos <= 3) return [0.998, 0.995, 0.99][pos - 1];                         // öğrenme seviyeleri
  const x = (l - 1) / (LG.LEVEL_COUNT - 1);
  let p = 0.97 - 0.62 * Math.pow(x, 1.5);
  p *= 1 - 0.02 * (pos - 1);
  if (pos === LG.WORLD_SIZE) p *= 0.8;                                                   // BOSS
  return p;
}

const upper = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((1 - p) * sorted.length)))];
const lower = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];

/** pOverride: botun hedef geçme oranını elle ver (gerçek oyuncu verisine göre yeniden ayar). Kayıttaki target hep tasarım hedefidir. */
function calibrateLevel(l, pOverride) {
  const type = LG.goalTypeFor(l), p = pOverride != null ? pOverride : targetPass(l), w = LG.worldOf(l);
  const tag = pOverride != null ? { target: +targetPass(l).toFixed(4), botTarget: +p.toFixed(4) } : {};
  const rand = E.mulberry32(700001 + l * 7919), upg = S.upgradesFor(w);
  if (type === "score") {
    const moves = LG.scoreMoves(l);
    const spec = LG.specFor(l, { moves, goal: 1e9 });
    const sc = [];
    for (let k = 0; k < GAMES; k++) sc.push(S.playSpec(spec, "greedy", rand, upg, "budget").score);
    sc.sort((a, b) => a - b);
    const r10 = v => Math.ceil(v / 10) * 10;
    const goal = r10(upper(sc, p));
    const s2 = Math.max(goal + 10, r10(upper(sc, p * STAR2)));
    const s3 = Math.max(s2 + 10, r10(upper(sc, p * STAR3)));
    return { level: l, type, target: +p.toFixed(4), moves, goal, s2, s3, median: sc[sc.length >> 1], ...tag };
  }
  // topla / buz: miktarı ayarla, hamleyi kalibre et
  let amount = type === "collect" ? LG.defaultCollectAmount(l) : LG.defaultIceCount(l);
  for (let iter = 0; iter < 4; iter++) {
    const cal = type === "collect" ? { moves: 60, amount } : { moves: 60, iceCount: amount };
    const spec = LG.specFor(l, cal);
    const need = [];
    for (let k = 0; k < GAMES; k++) need.push(S.playSpec(spec, "greedy", rand, upg, "objective").need);
    need.sort((a, b) => a - b);
    const m = lower(need, p);
    const ok = isFinite(m) && m >= MOVE_RANGE[0] && m <= MOVE_RANGE[1];
    const maxAmount = type === "collect" ? 60 : 42;
    if (ok || iter === 3) {
      const moves = isFinite(m) ? Math.max(MOVE_RANGE[0], Math.min(40, m)) : 40;
      const left2 = Math.max(1, moves - lower(need, p * STAR2));
      const left3 = Math.max(left2 + 1, moves - lower(need, p * STAR3));
      const rec = { level: l, type, target: +p.toFixed(4), moves, m2: isFinite(left2) ? left2 : 3, m3: isFinite(left3) ? left3 : 6, ...tag };
      if (type === "collect") rec.amount = amount; else rec.iceCount = amount;
      return rec;
    }
    const scale = isFinite(m) ? 22 / m : 0.6;
    amount = Math.max(4, Math.min(maxAmount, Math.round(amount * scale)));
  }
}

if (require.main === module) {
  const [a, b] = process.argv.slice(2);
  if (a === "merge") {
    const n = +b, all = [];
    for (let k = 0; k < n; k++) all.push(...JSON.parse(fs.readFileSync(path.join(__dirname, `levels.part${k}.json`))));
    all.sort((x, y) => x.level - y.level);
    fs.writeFileSync(path.join(__dirname, "levels.json"), JSON.stringify(all, null, 1));
    for (let k = 0; k < n; k++) fs.unlinkSync(path.join(__dirname, `levels.part${k}.json`));
    console.log("levels.json:", all.length, "seviye");
  } else {
    const part = +(a || 0), parts = +(b || 1), out = [];
    for (let l = 1; l <= LG.LEVEL_COUNT; l++) if ((l - 1) % parts === part) {
      out.push(calibrateLevel(l));
      if (l % 14 === part + 1) process.stdout.write(`parça ${part}: seviye ${l}\n`);
    }
    fs.writeFileSync(path.join(__dirname, `levels.part${part}.json`), JSON.stringify(out));
    console.log(`parça ${part} bitti: ${out.length} seviye`);
  }
}
module.exports = { targetPass, calibrateLevel };
