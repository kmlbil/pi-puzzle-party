// Değişmezlik kanıtı: ana içeriğin sabit tohumlu simülasyon parmak izi
//   node tools/fingerprint.js          → tools/fingerprint.json ile karşılaştırır (fark varsa çıkış kodu 1)
//   node tools/fingerprint.js --save   → referansı yeniden yazar (YALNIZCA bilinçli bir oynanış değişikliğinde)
//
// Kapsam: 112 seviye × 2 oyun + 7 günlük + 7 haftalık tahta.
//   oyun A: iyi oyuncu (greedy), kayıt kapalı     — puan/hamle/kare olayları
//   oyun B: zayıf oyuncu (random), kayıt açık      — arayüzün gördüğü her karenin tahta görüntüsü
// Her hamlede: hamle, kareler (tüm alanlarıyla), tahta, buz, puan, kalan hamle, toplanan → SHA-256 zinciri.
// Motorda tek bir fazladan rand() çağrısı bile sonraki tüm düşen taşları kaydırır ve burada yakalanır.
"use strict";
const crypto = require("crypto");
const fs = require("fs");
const E = require("../src/engine.js");
const LG = require("../src/levelgen.js");
const S = require("./sim.js");
const LEVELS = require("./levels.json");

const FILE = __dirname + "/fingerprint.json";
const DAILY_KEYS = ["2026-01-01", "2026-03-14", "2026-06-28", "2026-09-09", "2026-12-11", "2027-02-02", "2027-07-22"];
const WEEK_KEY = "2026-W50";

function play(spec, bot, seed, upgrades, record) {
  const rand = E.mulberry32(seed);
  const s = E.createState(spec, { rand, upgrades });
  const h = crypto.createHash("sha256");
  h.update(JSON.stringify({ grid: s.grid, ice: s.ice, moves: s.moves }));
  let n = 0;
  while (s.moves > 0) {
    const m = S.chooseMove(s, bot, rand);
    if (!m) break;
    const res = E.applyMove(s, m, record);
    h.update(JSON.stringify({ m, res, grid: s.grid, ice: s.ice, score: s.score, moves: s.moves, col: s.collected }));
    n++;
  }
  return { hash: h.digest("hex").slice(0, 16), score: s.score, used: s.movesUsed, won: E.isWon(s), stars: E.starsFor(s), n };
}

function run() {
  const out = { levels: {}, daily: {}, weekly: {} };
  for (const cal of LEVELS) {
    const l = cal.level, spec = LG.specFor(l, cal);
    const a = play(spec, "greedy", 7000 + l * 31, S.upgradesFor(LG.worldOf(l)), false);
    const b = play(spec, "random", 9100 + l * 17, new Array(10).fill(1), true);
    out.levels[l] = { a, b };
  }
  for (const k of DAILY_KEYS) out.daily[k] = play(LG.dailySpec(k), "greedy", LG.dailySeed(k), new Array(10).fill(2), true);
  for (let b = 0; b < LG.WEEKLY_BOARDS; b++) { const sp = LG.weeklySpec(WEEK_KEY, b); out.weekly[b] = play(sp, "greedy", sp.seed, new Array(10).fill(2), false); }
  out.total = crypto.createHash("sha256").update(JSON.stringify([out.levels, out.daily, out.weekly])).digest("hex");
  return out;
}

const t0 = Date.now();
const cur = run();
const secs = ((Date.now() - t0) / 1000).toFixed(1);
if (process.argv.includes("--save")) {
  fs.writeFileSync(FILE, JSON.stringify(cur, null, 1));
  console.log("referans yazıldı:", Object.keys(cur.levels).length, "seviye · toplam", cur.total.slice(0, 16), "·", secs, "sn");
  process.exit(0);
}
if (!fs.existsSync(FILE)) { console.log("referans yok: önce --save"); process.exit(2); }
const ref = JSON.parse(fs.readFileSync(FILE, "utf8"));
if (ref.total === cur.total) { console.log("✓ parmak izi birebir aynı ·", cur.total.slice(0, 16), "·", secs, "sn"); process.exit(0); }
let diffs = 0;
const cmp = (name, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) { if (diffs++ < 12) console.log("  ✗", name, JSON.stringify(y), "→", JSON.stringify(x)); } };
for (const l in ref.levels) { cmp("seviye " + l + " A", cur.levels[l].a, ref.levels[l].a); cmp("seviye " + l + " B", cur.levels[l].b, ref.levels[l].b); }
for (const k in ref.daily) cmp("günlük " + k, cur.daily[k], ref.daily[k]);
for (const b in ref.weekly) cmp("haftalık " + b, cur.weekly[b], ref.weekly[b]);
console.log("✗ PARMAK İZİ DEĞİŞTİ:", diffs, "fark");
process.exit(1);
