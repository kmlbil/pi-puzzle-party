/* Pi Puzzle Party — seviye tanımları
 * Her seviyenin yapısı (hedef türü, engeller, BOSS kuralı, buz deseni) buradan, belirlenimci olarak üretilir.
 * Sayısal zorluk (hedef puan, hamle, yıldız eşikleri) ise kalibrasyondan gelir: LEVEL_DATA (tools/levels.json).
 * Oyun ve simülasyon bu dosyayı ortak kullanır.
 */
(function (root) {
  "use strict";
  const E = root.PiEngine || (typeof require !== "undefined" ? require("./engine.js") : null);

  const WORLD_SIZE = 7, WORLD_COUNT = 16, LEVEL_COUNT = WORLD_SIZE * WORLD_COUNT;
  const WORLD_NAMES = ["π Vadisi 🌱", "Sayılar Ormanı 🌲", "Kesir Mağaraları 💎", "Sonsuzluk Çölü ♾️",
    "Teorem Zirvesi ⛰️", "Geometri Adaları 🏝️", "Asal Bataklığı 🐸", "Logaritma Vadisi 📉",
    "Olasılık Limanı ⚓", "Matris Labirenti 🧩", "Türev Uçurumu 🪂", "İntegral Nehri 🌊",
    "Fraktal Ormanı ❄️", "Kuantum Boşluğu 🌌", "Kaos Fırtınası 🌀", "Yokluk Kapısı 🚪"];

  const worldOf = l => Math.ceil(l / WORLD_SIZE);
  const posOf = l => ((l - 1) % WORLD_SIZE) + 1;
  const isBoss = l => l % WORLD_SIZE === 0;

  // Yeni karakterler: durak 4 / 8 / 12 / 16
  const CHAR_INTRO = { 6: 4, 7: 8, 8: 12, 9: 16 };
  const MAX_ON_BOARD = 7;        // 7×7 tahtada 7'den fazla renk oynanışı kilitliyor (ölçüldü)
  function unlockedChars(w) { const out = [0, 1, 2, 3, 4, 5]; for (const t in CHAR_INTRO) if (w >= CHAR_INTRO[t]) out.push(+t); return out; }
  function newestChar(w) { let best = -1; for (const t in CHAR_INTRO) if (CHAR_INTRO[t] <= w && (best < 0 || CHAR_INTRO[t] > CHAR_INTRO[best])) best = +t; return best; }
  function introWorldChar(w) { for (const t in CHAR_INTRO) if (CHAR_INTRO[t] === w) return +t; return -1; }
  /** Seviyenin tahtasındaki karakterler: en fazla 7; tanıtım durağında yeni karakter her seviyede var, Bilge son durakta hep var */
  function paletteFor(l) {
    const w = worldOf(l), all = unlockedChars(w);
    if (all.length <= MAX_ON_BOARD) return all;
    const must = [];
    const intro = introWorldChar(w); if (intro >= 0) must.push(intro);
    if (w === WORLD_COUNT && must.indexOf(9) < 0) must.push(9);
    const rest = all.filter(t => must.indexOf(t) < 0);
    const rand = E.mulberry32(5003 + l * 977);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return must.concat(rest).slice(0, MAX_ON_BOARD).sort((a, b) => a - b);
  }
  const colorsForLevel = l => paletteFor(l).length;

  // Puan seviyelerinde hamle sayısı (diğer hedeflerde hamle kalibrasyondan gelir)
  const scoreMoves = l => Math.max(17, 26 - Math.floor((l - 1) / 3)) + (isBoss(l) ? 2 : 0);

  function goalTypeFor(l) {
    const w = worldOf(l), p = posOf(l);
    if (p === WORLD_SIZE) return "score";                                   // BOSS: puan + BOSS kuralı
    if (w === 1) return ["score", "score", "collect", "score", "collect", "score"][p - 1];
    return ["score", "collect", "ice", "score", "collect", "ice"][p - 1];
  }

  function obstaclesFor(l) {
    const w = worldOf(l);
    return {
      locks: w >= 3 ? Math.min(10, w - 1) : 0,          // kilit: durak 3'ten
      stones: w >= 5 ? Math.min(8, w - 3) : 0,          // kaya: durak 5'ten
      stoneHp: w >= 10 ? 2 : 1
    };
  }

  // BOSS kuralı: her k hamlede bir taş "yokluğa düşer" (kayaya dönüşür)
  function ruleFor(l) {
    const w = worldOf(l);
    if (w === WORLD_COUNT) return { stoneEvery: l === LEVEL_COUNT ? 2 : 3, name: "Yokluk" };
    if (isBoss(l)) return { stoneEvery: w === 1 ? 6 : 4, name: "Kaya yağmuru" };
    return null;
  }

  const defaultCollectAmount = l => 12 + worldOf(l);
  const defaultIceCount = l => Math.min(26, 6 + 2 * worldOf(l));

  function iceLayout(l, count) {
    const rand = E.mulberry32(9001 + l * 131), w = worldOf(l);
    const cells = [];
    for (let r = 1; r < 7; r++) for (let c = 0; c < 7; c++) cells.push(r * 7 + c);   // üst satır hariç
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    // simetri: seçilen her karenin yatay aynasını da ekle
    const pick = new Set();
    for (const p of cells) {
      if (pick.size >= count) break;
      const r = (p / 7) | 0, c = p % 7, m = r * 7 + (6 - c);
      pick.add(p); if (pick.size < count) pick.add(m);
    }
    const ice = new Array(49).fill(0), dbl = w >= 11 ? 0.6 : w >= 6 ? 0.3 : 0;
    let k = 0; const nDouble = Math.floor(pick.size * dbl);
    for (const p of pick) ice[p] = k++ < nDouble ? 2 : 1;
    return ice;
  }

  /** Seviye tanımı. cal: kalibrasyon kaydı (yoksa varsayılanlarla) */
  function specFor(l, cal) {
    cal = cal || {};
    const type = goalTypeFor(l), palette = paletteFor(l), colors = palette.length, ob = obstaclesFor(l);
    const spec = {
      level: l, world: worldOf(l), pos: posOf(l), boss: isBoss(l), colors, palette,
      locks: ob.locks, stones: ob.stones, stoneHp: ob.stoneHp, rule: ruleFor(l),
      ice: null, iceTotal: 0, moves: 0, goal: null, stars: {}
    };
    if (type === "score") {
      spec.moves = cal.moves || scoreMoves(l);
      spec.goal = { type, value: cal.goal || 1000 };
      spec.stars = { s2: cal.s2 || 1500, s3: cal.s3 || 2000 };
    } else if (type === "collect") {
      spec.moves = cal.moves || 22;
      const intro = introWorldChar(worldOf(l));                        // tanıtım durağında yeni karakteri topla
      const t = intro >= 0 && palette.indexOf(intro) >= 0 ? intro : palette[(l * 7 + 3) % colors];
      spec.goal = { type, t, amount: cal.amount || defaultCollectAmount(l) };
      spec.stars = { m2: cal.m2 || 3, m3: cal.m3 || 6 };
    } else {
      const count = cal.iceCount || defaultIceCount(l);
      spec.ice = iceLayout(l, count);
      spec.iceTotal = spec.ice.reduce((a, b) => a + b, 0);
      spec.moves = cal.moves || 22;
      spec.goal = { type };
      spec.stars = { m2: cal.m2 || 3, m3: cal.m3 || 6 };
    }
    return spec;
  }

  /** Günün bulmacası: herkes aynı tahtayı ve aynı düşen taşları görür (tarih tohumlu). Puan avı, 25 hamle. */
  function dailySeed(dateKey) { let h = 2166136261; for (const ch of dateKey) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function dailySpec(dateKey) {
    const seed = dailySeed(dateKey), r = E.mulberry32(seed);
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const palette = pool.slice(0, 6 + Math.floor(r() * 2)).sort((a, b) => a - b);
    return {
      level: 0, daily: true, dateKey, seed, world: 0, pos: 0, boss: false,
      palette, colors: palette.length, locks: 2 + Math.floor(r() * 4), stones: Math.floor(r() * 3), stoneHp: 1,
      rule: null, ice: null, iceTotal: 0, moves: 25,
      goal: { type: "score", value: 1e9 }, stars: { s2: 1e9, s3: 1e9 }
    };
  }

  // ---------- Haftalık turnuva ----------
  // Hafta anahtarı: UTC'ye göre ISO hafta ("2026-W50"). Pazartesi 00:00 UTC'de (TR 03:00) yeni hafta başlar.
  const WEEKLY_BOARDS = 7, WEEKLY_MOVES = 20;
  function weekKey(date) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dow = d.getUTCDay() || 7;                       // Pazartesi=1 … Pazar=7
    d.setUTCDate(d.getUTCDate() + 4 - dow);               // haftanın perşembesi ISO yılını belirler
    const y = d.getUTCFullYear(), w = Math.ceil(((d - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
    return y + "-W" + String(w).padStart(2, "0");
  }
  /** Haftanın pazartesisi (UTC, ms) — "pazartesi sıfırlanır" geri sayımı için */
  function weekStart(date) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() || 7) - 1));
    return d.getTime();
  }
  /** Haftanın b. tahtası (0–6): her biri farklı karakter paleti ve giderek artan engeller. Puan avı, 20 hamle. */
  function weeklySpec(wk, b) {
    const seed = dailySeed("W|" + wk + "|" + b), r = E.mulberry32(seed);
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const palette = pool.slice(0, 6 + (b >= 4 ? 1 : Math.floor(r() * 2))).sort((a, c) => a - c);
    return {
      level: 0, weekly: true, weekKey: wk, board: b, seed, world: 0, pos: 0, boss: false,
      palette, colors: palette.length,
      locks: 1 + b + Math.floor(r() * 3), stones: Math.floor(b / 2) + Math.floor(r() * 2), stoneHp: b >= 5 ? 2 : 1,
      rule: null, ice: null, iceTotal: 0, moves: WEEKLY_MOVES,
      goal: { type: "score", value: 1e9 }, stars: { s2: 1e9, s3: 1e9 }
    };
  }

  // ---------- Matematik Kulesi (ayrı mod; ana seviyeleri etkilemez) ----------
  // Kat k (1–5): π'nin ilk k+2 basamağı. Tahta, engel ve palet ilgili durağın BOSS seviyesinden (7k) gelir;
  // BOSS kuralı (kaya yağmuru) kulede yok. Hamle ve yıldız eşikleri 3. aşamada kalibre edilecek (cal).
  const PI_DIGITS = [3, 1, 4, 1, 5, 9, 2, 6];
  const TOWER_FLOORS = 16, TOWER_OPEN = 5;
  const towerDigits = k => k + 2;                                   // 3, 4, 5, 6, 7 basamak
  const towerUnlockLevel = k => k * WORLD_SIZE;                     // kat k ← durak k'nın BOSS'u
  function towerSpec(k, cal) {
    cal = cal || {};
    if (k < 1 || k > TOWER_OPEN) return null;
    const l = towerUnlockLevel(k), palette = paletteFor(l), ob = obstaclesFor(l), L = towerDigits(k);
    return {
      level: 0, tower: true, floor: k, world: worldOf(l), pos: 0, boss: false,
      palette, colors: palette.length, locks: ob.locks, stones: ob.stones, stoneHp: ob.stoneHp,
      rule: null, ice: null, iceTotal: 0,
      numbers: { rate: 0.25, boost: 0.35 },
      moves: cal.moves || 10 + 3 * L,                               // geçici (kalibrasyon öncesi)
      goal: { type: "sequence", seq: PI_DIGITS.slice(0, L) },
      stars: { m2: cal.m2 || 3, m3: cal.m3 || 6 }
    };
  }

  const api = { WORLD_SIZE, WORLD_COUNT, LEVEL_COUNT, WORLD_NAMES, CHAR_INTRO,
    PI_DIGITS, TOWER_FLOORS, TOWER_OPEN, towerDigits, towerUnlockLevel, towerSpec,
    worldOf, posOf, isBoss, colorsForLevel, paletteFor, unlockedChars, newestChar, introWorldChar, MAX_ON_BOARD, scoreMoves, goalTypeFor, obstaclesFor, ruleFor,
    iceLayout, specFor, dailySpec, dailySeed, defaultCollectAmount, defaultIceCount,
    WEEKLY_BOARDS, WEEKLY_MOVES, weekKey, weekStart, weeklySpec };
  root.PiLevels = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
