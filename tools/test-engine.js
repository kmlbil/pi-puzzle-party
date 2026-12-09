// Motor birim testleri: node tools/test-engine.js
"use strict";
const E = require("../src/engine.js");
const LG = require("../src/levelgen.js");

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log("  ✗", name); } }

// Elle tahta kurmak için: harf haritası -> hücre
// a..j = renk 0..9, A..J = o rengin özel taşı, * = gökkuşağı, # = kaya, kilitli: renk harfinden sonra '!'
function board(rows, extra) {
  const spec = Object.assign({ colors: 6, moves: 20, goal: { type: "score", value: 99999 }, locks: 0, stones: 0, stars: {} }, extra || {});
  const s = E.createState(spec, { rand: E.mulberry32(1) });
  const toks = rows.join(" ").trim().split(/\s+/);
  if (toks.length !== 49) throw new Error("49 hücre gerekli: " + toks.length);
  s.grid = toks.map(tk => {
    const lock = tk.endsWith("!"); const ch = tk[0];
    if (ch === "*") return { t: E.RAINBOW, sp: E.SP_RAINBOW };
    if (ch === "#") return { t: E.STONE, sp: 0, hp: +(tk[1] || 1) };
    if (ch >= "A" && ch <= "J") return { t: ch.charCodeAt(0) - 65, sp: E.SP_CHAR };
    return Object.assign({ t: ch.charCodeAt(0) - 97, sp: 0 }, lock ? { lock: true } : {});
  });
  return s;
}
// Eşleşmesiz dolgu deseni (6 renk, hiçbir yönde 3'lü yok)
const FILL = [
  "a b c d e f a", "c d e f a b c", "e f a b c d e", "a b c d e f a", "c d e f a b c", "e f a b c d e", "a b c d e f a"
];

console.log("1) Yetenek alanları (merkez 3,3)");
{
  const s = board(FILL), i = E.idx(3, 3);
  const size = (t, L) => E.abilityCells(s, t, L, i, true).cells.size;
  ok(size(0, 1) === 9 && size(0, 2) === 16 && size(0, 3) === 25 && size(0, 4) === 49, "Sinirli 9/16/25/49");
  ok(size(4, 1) === 13 && size(4, 4) === 49, "Havalı satır+sütun 13, kademe4 tüm tahta");
  ok(size(5, 1) === 9 && size(5, 2) === 13, "Aşık artı r2=9, r3=13");
  ok(size(6, 1) === 13, "Kararlı X = 13");
  ok(size(8, 1) === 13 && E.abilityCells(s, 8, 1, i, true).bonus === 2, "Hayalet elmas 13, +2 hamle");
  ok(E.abilityCells(s, 2, 1, i, true).bonus === 1 && size(2, 1) === 7, "Uykulu sütun 7, +1 hamle");
  ok(size(9, 1) > size(4, 1) && size(9, 4) === 49, "Bilge > Havalı, kademe4 tüm tahta");
  for (let t = 0; t < 10; t++) {
    let mono = true; for (let L = 1; L < 4; L++) if (size(t, L + 1) < size(t, L)) mono = false;
    ok(mono, "kademe arttıkça alan küçülmez: tip " + t);
  }
}

console.log("2) Kilit: eşleşmede açılır, taş kalır");
{
  const s = board([
    "a a b! b c d e", ...FILL.slice(1)]);
  s.grid[E.idx(0, 2)] = { t: 0, sp: 0, lock: true };       // a a [a kilitli] -> 3'lü
  s.grid[E.idx(0, 3)] = { t: 1, sp: 0 };
  // satır 0: a a a! b c d e  -> zaten eşleşme var; doğrudan kaskadı tetiklemek için geçerli bir takas yerine iç fonksiyon yok,
  // bu yüzden başka bir yerde takas yapıp kaskadın bunu da işlemesini bekleriz.
  const before = s.grid[E.idx(0, 2)];
  const mv = E.legalMoves(s)[0];
  const res = E.applyMove(s, mv, false);
  ok(res.valid, "hamle geçerli");
  ok(s.score > 0, "puan arttı");
  ok(!before.lock, "kilit açıldı");
}

console.log("3) Kaya: yanında eşleşme olunca kırılır");
{
  const s = board(FILL);
  s.grid[E.idx(6, 0)] = { t: 2, sp: 0 }; s.grid[E.idx(6, 1)] = { t: 2, sp: 0 }; s.grid[E.idx(5, 2)] = { t: 2, sp: 0 };
  s.grid[E.idx(6, 3)] = { t: E.STONE, sp: 0, hp: 1 };
  const res = E.applyMove(s, { kind: "swap", a: E.idx(5, 2), b: E.idx(6, 2) }, false);
  ok(res.valid, "takas geçerli");
  ok(s.stonesBroken === 1, "kaya kırıldı");
}

console.log("4) Buz: o karede vuruş olunca katman azalır");
{
  const s = board(FILL);
  s.grid[E.idx(6, 0)] = { t: 2, sp: 0 }; s.grid[E.idx(6, 1)] = { t: 2, sp: 0 }; s.grid[E.idx(5, 2)] = { t: 2, sp: 0 };
  s.ice[E.idx(6, 0)] = 2; s.ice[E.idx(6, 1)] = 1;
  E.applyMove(s, { kind: "swap", a: E.idx(5, 2), b: E.idx(6, 2) }, false);
  ok(s.ice[E.idx(6, 1)] === 0, "tek katman bitti");
  ok(s.ice[E.idx(6, 0)] <= 1, "çift katman 1 azaldı (kaskad varsa daha fazla)");
}

console.log("5) Gökkuşağı π: takaslandığı rengin tamamını siler");
{
  const s = board(FILL);
  const colorCount = () => s.grid.filter(x => x && x.sp === 0 && x.t === 1).length;
  s.grid[E.idx(3, 3)] = { t: E.RAINBOW, sp: E.SP_RAINBOW };
  const neighborColor = s.grid[E.idx(3, 4)].t;
  const res = E.applyMove(s, { kind: "swap", a: E.idx(3, 3), b: E.idx(3, 4) }, true);
  ok(res.valid && res.frames.some(f => f.kind === "rainbow"), "gökkuşağı karesi oluştu");
  const rf = res.frames.find(f => f.kind === "rainbow");
  ok(rf.fx.color === neighborColor, "hedef renk = takaslanan taşın rengi");
  ok(rf.removed.length >= 7, "o rengin taşları silindi (" + rf.removed.length + ")");
}

console.log("6) 4'lü -> özel taş, 5'li -> gökkuşağı");
{
  const s = board(FILL);
  for (let c = 0; c < 3; c++) s.grid[E.idx(6, c)] = { t: 4, sp: 0 };
  s.grid[E.idx(6, 3)] = { t: 5, sp: 0 }; s.grid[E.idx(5, 3)] = { t: 4, sp: 0 };
  s.grid[E.idx(6, 4)] = { t: 4, sp: 0 };
  const res = E.applyMove(s, { kind: "swap", a: E.idx(5, 3), b: E.idx(6, 3) }, true);
  const created = res.frames.flatMap(f => f.created || []);
  ok(created.some(c => c.sp === E.SP_RAINBOW), "5'li eşleşme gökkuşağı yarattı");
}
{
  const s = board(FILL);
  for (let c = 0; c < 3; c++) s.grid[E.idx(6, c)] = { t: 4, sp: 0 };
  s.grid[E.idx(6, 3)] = { t: 5, sp: 0 }; s.grid[E.idx(5, 3)] = { t: 4, sp: 0 };
  s.grid[E.idx(6, 4)] = { t: 1, sp: 0 };                    // 5'li olmasın
  const res = E.applyMove(s, { kind: "swap", a: E.idx(5, 3), b: E.idx(6, 3) }, true);
  const created = res.frames.flatMap(f => f.created || []);
  ok(created.some(c => c.sp === E.SP_CHAR && c.t === 4), "4'lü eşleşme o rengin özel taşını yarattı");
}

console.log("7) Kombo: iki özel taş takası");
{
  const s = board(FILL);
  s.grid[E.idx(3, 3)] = { t: 4, sp: E.SP_CHAR }; s.grid[E.idx(3, 4)] = { t: 0, sp: E.SP_CHAR };
  const res = E.applyMove(s, { kind: "swap", a: E.idx(3, 3), b: E.idx(3, 4) }, true);
  const cf = res.frames.find(f => f.kind === "combo");
  ok(!!cf, "kombo karesi");
  ok(cf && cf.removed.length >= 30, "Havalı+Sinirli kombo geniş alan (" + (cf && cf.removed.length) + ")");
  ok(s.combosMade === 1, "kombo sayacı");
}
{
  const s = board(FILL);
  s.grid[E.idx(3, 3)] = { t: E.RAINBOW, sp: E.SP_RAINBOW }; s.grid[E.idx(3, 4)] = { t: E.RAINBOW, sp: E.SP_RAINBOW };
  const res = E.applyMove(s, { kind: "swap", a: E.idx(3, 3), b: E.idx(3, 4) }, true);
  const cf = res.frames.find(f => f.kind === "combo");
  ok(cf && cf.removed.length === 49, "gökkuşağı+gökkuşağı tüm tahta");
}

console.log("8) Zincirleme: patlamaya yakalanan özel taş kendi gücünü tetikler");
{
  const s = board(FILL);
  s.grid[E.idx(3, 3)] = { t: 0, sp: E.SP_CHAR };      // Sinirli 3×3
  s.grid[E.idx(3, 4)] = { t: 4, sp: E.SP_CHAR };      // komşu Havalı -> zincir
  const res = E.applyMove(s, { kind: "tap", i: E.idx(3, 3) }, true);
  ok(res.frames.some(f => f.kind === "chain" && f.fx && f.fx.t === 4), "Havalı zincirle tetiklendi");
}

console.log("9) Bonus hamle (Uykulu +1)");
{
  const s = board(FILL);
  s.grid[E.idx(3, 3)] = { t: 2, sp: E.SP_CHAR };
  const m0 = s.moves; E.applyMove(s, { kind: "tap", i: E.idx(3, 3) }, false);
  ok(s.moves === m0 - 1 + 1 + (s.bonusTotal - 1), "hamle: -1 +bonus (" + m0 + "->" + s.moves + ")");
}

console.log("10) Hedefler: topla / buz / puan");
{
  const spec = LG.specFor(10, { moves: 5, amount: 3 });         // durak 2, pos 3 -> buz
  ok(spec.goal.type === "ice" && spec.iceTotal > 0, "seviye 10 buz hedefi");
  const s2 = LG.specFor(9, { moves: 30, amount: 3 });            // pos 2 -> topla
  ok(s2.goal.type === "collect", "seviye 9 topla hedefi");
  const st = E.createState(s2, { rand: E.mulberry32(5) });
  let guard = 0; while (!E.isWon(st) && !E.isLost(st) && guard++ < 100) { const mv = E.legalMoves(st); E.applyMove(st, mv[0], false); }
  ok(E.isWon(st), "3 taş toplanınca kazanılır");
  ok(LG.specFor(112).rule.stoneEvery === 2 && LG.specFor(14).rule.stoneEvery === 4, "BOSS kuralları");
}

console.log("11) Günün bulmacası tekrarlanabilir");
{
  const run = () => { const sp = LG.dailySpec("2026-12-09"); const s = E.createState(sp, { rand: E.mulberry32(sp.seed) });
    for (let k = 0; k < 10; k++) { const mv = E.legalMoves(s); E.applyMove(s, mv[mv.length >> 1], false); } return s.score + "|" + s.grid.map(x => x.t).join(","); };
  ok(run() === run(), "aynı tarih -> aynı tahta ve aynı sonuç");
}

console.log("12) Değişmezlikler: 2.000 oyun, tüm seviye türleri");
{
  const rand = E.mulberry32(42); let bad = [], moves = 0, shuffles = 0, chains = 0, combos = 0, rainbows = 0;
  for (let k = 0; k < 2000; k++) {
    const l = 1 + (k % LG.LEVEL_COUNT);
    const spec = LG.specFor(l, { moves: 25, goal: 999999, amount: 999, iceCount: 18 });
    const s = E.createState(spec, { rand, upgrades: [1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3), 1 + (k % 3)] });
    if (E.findRuns(s.grid).length) bad.push("başlangıçta eşleşme L" + l);
    let lastScore = 0, lastIce = E.iceLeft(s);
    while (s.moves > 0) {
      const mv = E.legalMoves(s);
      if (!mv.length) { bad.push("hamle yok L" + l); break; }
      const m = mv[Math.floor(rand() * mv.length)];
      const before = s.moves, bonusBefore = s.bonusTotal;
      const res = E.applyMove(s, m, false); moves++;
      if (!res.valid) { bad.push("geçersiz sayıldı L" + l); break; }
      if (s.grid.some(x => !x)) bad.push("boş kare L" + l);
      if (E.findRuns(s.grid).length) bad.push("bekleyen eşleşme L" + l);
      if (!E.hasAnyMove(s)) bad.push("kilitlendi L" + l);
      if (s.moves !== before - 1 + (s.bonusTotal - bonusBefore)) bad.push("hamle sayacı L" + l);
      if (s.score < lastScore) bad.push("puan azaldı L" + l);
      if (E.iceLeft(s) > lastIce) bad.push("buz arttı L" + l);
      lastScore = s.score; lastIce = E.iceLeft(s);
      for (const f of res.frames) { if (f.kind === "shuffle") shuffles++; if (f.kind === "chain") chains++; if (f.kind === "combo") combos++; if (f.kind === "rainbow") rainbows++; }
    }
  }
  ok(bad.length === 0, "değişmezlik ihlali: " + bad.slice(0, 5).join("; ") + (bad.length > 5 ? " … (" + bad.length + ")" : ""));
  console.log(`   ${moves} hamle · ${shuffles} karıştırma · ${chains} zincirleme · ${combos} kombo · ${rainbows} gökkuşağı`);
}

console.log(`\nSonuç: ${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
