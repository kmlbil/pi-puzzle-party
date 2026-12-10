// Gerçek oyuncu ↔ tasarım hedefi karşılaştırması ve hedef yeniden ayarı
//
// Sunucu her seviyede gerçek deneme/galibiyet sayısını tutar (/api/stats). Bu araç:
//   1) Her seviyede gerçek geçme oranı r'yi ve %95 Wilson aralığını hesaplar.
//   2) Tasarım hedefi p (levels.json "target") bu aralığın dışındaysa ve fark anlamlıysa seviyeyi işaretler.
//   3) Yeni bot hedefi: logit(p_bot) = logit(p_bot_eski) + (logit(p) − logit(r̂)),  r̂ = hedefe doğru büzülmüş oran
//      (az veride aşırı tepkiyi önler: r̂ = (wins + k·p) / (attempts + k), k = 20).
//      Böylece gerçek oyuncular hedefin altında kalıyorsa seviye kolaylaşır, üstündeyse zorlaşır.
//   4) --apply ile işaretli seviyeleri aynı simülasyonla yeniden kalibre edip levels.json'a yazar.
//
// Kullanım:
//   node tools/real-vs-bot.js                         canlı API (config.json) · yalnızca rapor
//   node tools/real-vs-bot.js --min 30 --apply        en az 30 denemeli seviyelerde uygula
//   node tools/real-vs-bot.js --stats ornek.json      dosyadan veri ({levels:[{level,attempts,wins}]})
//   node tools/real-vs-bot.js --relative              genel insan-bot farkını çıkar, yalnızca eğriden sapanları düzelt
"use strict";
const fs = require("fs"), path = require("path");
const LEVELS_PATH = path.join(__dirname, "levels.json");

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const MIN = +opt("--min", 30), APPLY = !!opt("--apply", false), RELATIVE = !!opt("--relative", false), K = 20;
const logit = p => Math.log(p / (1 - p)), logistic = x => 1 / (1 + Math.exp(-x));
const clamp = (p, a = 0.01, b = 0.995) => Math.min(b, Math.max(a, p));
function wilson(w, n, z = 1.96) {
  const p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}

async function loadStats() {
  const f = opt("--stats", null);
  if (f) return JSON.parse(fs.readFileSync(f, "utf8"));
  const api = (JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config.json"), "utf8")).apiUrl || "").replace(/\/+$/, "");
  if (!api) throw new Error("config.json içinde apiUrl yok");
  const r = await fetch(api + "/api/stats");
  return r.json();
}

/** Raporu hesapla (saf fonksiyon: test edilebilir) */
function analyse(stats, levels, { min = MIN, relative = RELATIVE } = {}) {
  const rows = [];
  for (const s of stats.levels || []) {
    const L = levels[s.level - 1]; if (!L || s.attempts < 1) continue;
    const p = clamp(L.target), pBot = clamp(L.botTarget != null ? L.botTarget : L.target);
    const r = s.wins / s.attempts, [lo, hi] = wilson(s.wins, s.attempts);
    const rHat = clamp((s.wins + K * p) / (s.attempts + K));
    rows.push({ level: s.level, type: L.type, n: s.attempts, wins: s.wins, real: r, lo, hi, target: p, pBot, rHat,
      gap: logit(p) - logit(rHat) });
  }
  // Genel insan–bot farkı (yeterli veri olan seviyelerde, denemeyle ağırlıklı ortalama logit farkı)
  const enough = rows.filter(x => x.n >= min);
  const W = enough.reduce((a, x) => a + x.n, 0);
  const globalGap = W ? enough.reduce((a, x) => a + x.n * x.gap, 0) / W : 0;
  for (const x of rows) {
    const g = relative ? x.gap - globalGap : x.gap;
    x.flag = x.n >= min && (x.target < x.lo || x.target > x.hi) && Math.abs(g) > 0.25;
    x.newBot = x.flag ? clamp(logistic(logit(x.pBot) + g)) : null;
    x.verdict = x.n < min ? "veri az" : !x.flag ? "uygun" : (x.real < x.target ? "ÇOK ZOR → kolaylaştır" : "ÇOK KOLAY → zorlaştır");
  }
  return { rows, globalGap, levelsWithData: enough.length, totalAttempts: rows.reduce((a, x) => a + x.n, 0) };
}

async function main() {
  const levels = JSON.parse(fs.readFileSync(LEVELS_PATH, "utf8"));
  const stats = await loadStats();
  const rep = analyse(stats, levels);
  const pct = v => (v * 100).toFixed(0).padStart(3) + "%";
  console.log(`Toplam deneme: ${rep.totalAttempts} · en az ${MIN} denemeli seviye: ${rep.levelsWithData}/112`);
  if (rep.levelsWithData) console.log(`Genel fark (logit): ${rep.globalGap.toFixed(2)}  → gerçek oyuncular hedeften ${rep.globalGap > 0 ? "DAHA ZOR" : "DAHA KOLAY"} buluyor` + (RELATIVE ? " (çıkarıldı)" : ""));
  console.log("\nSv  tür      deneme  gerçek  [%95 aralık]   hedef  karar");
  for (const x of rep.rows.filter(x => x.n >= Math.min(MIN, 5))) {
    console.log(`${String(x.level).padStart(3)} ${x.type.padEnd(8)} ${String(x.n).padStart(6)}  ${pct(x.real)}   [${pct(x.lo)}–${pct(x.hi)}]  ${pct(x.target)}  ${x.verdict}${x.flag ? `  (bot hedefi ${pct(x.pBot)} → ${pct(x.newBot)})` : ""}`);
  }
  const flagged = rep.rows.filter(x => x.flag);
  fs.writeFileSync(path.join(__dirname, "real-report.json"), JSON.stringify({ at: new Date().toISOString(), ...rep }, null, 1));
  if (!flagged.length) { console.log("\nYeniden ayar gereken seviye yok."); return; }
  console.log(`\n${flagged.length} seviye işaretlendi.` + (APPLY ? " Yeniden kalibre ediliyor…" : " Uygulamak için: --apply"));
  if (!APPLY) return;
  const { calibrateLevel } = require("./calibrate.js");
  for (const x of flagged) {
    const old = levels[x.level - 1], neu = calibrateLevel(x.level, x.newBot);
    levels[x.level - 1] = neu;
    const show = o => o.type === "score" ? `hedef ${o.goal} puan / ${o.moves} hamle` : `${o.moves} hamle (${o.amount || o.iceCount} ${o.type === "collect" ? "toplanacak" : "buz"})`;
    console.log(`  Sv ${x.level}: ${show(old)}  →  ${show(neu)}`);
  }
  fs.writeFileSync(LEVELS_PATH, JSON.stringify(levels, null, 1));
  console.log("levels.json güncellendi. Sonra: node tools/build.js ve yayınla (sunucu da aynı dosyayla doğrular).");
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { analyse, wilson };
