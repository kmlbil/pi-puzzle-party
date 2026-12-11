// Matematik Kulesi motor testleri (sayı taşları + π Dizisi): node tools/test-tower.js
"use strict";
const E = require("../src/engine.js");
const LG = require("../src/levelgen.js");
const S = require("./sim.js");
const LEVELS = require("./levels.json");

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log("  ✗", name); } }

// Elle tahta: a..j renk, A..J özel, * gökkuşağı, #/#2 kaya, '!' kilit, ':d' rakam  (ör. "a!:3")
function board(rows, seq, extra) {
  const spec = Object.assign({ colors: 6, moves: 20, locks: 0, stones: 0, numbers: { rate: 0, boost: 0 },
    goal: { type: "sequence", seq: seq || [3, 1, 4] }, stars: { m2: 3, m3: 6 } }, extra || {});
  const s = E.createState(spec, { rand: E.mulberry32(1) });
  const toks = rows.join(" ").trim().split(/\s+/);
  if (toks.length !== 49) throw new Error("49 hücre gerekli: " + toks.length);
  s.grid = toks.map(tk => {
    const [body, dg] = tk.split(":"), lock = body.endsWith("!"), ch = body[0];
    let x;
    if (ch === "*") x = { t: E.RAINBOW, sp: E.SP_RAINBOW };
    else if (ch === "#") x = { t: E.STONE, sp: 0, hp: +(body[1] || 1) };
    else if (ch >= "A" && ch <= "J") x = { t: ch.charCodeAt(0) - 65, sp: E.SP_CHAR };
    else x = { t: ch.charCodeAt(0) - 97, sp: 0 };
    if (lock) x.lock = true;
    if (dg !== undefined) x.n = +dg;
    return x;
  });
  return s;
}
const FILL = ["a b c d e f a", "c d e f a b c", "e f a b c d e", "a b c d e f a", "c d e f a b c", "e f a b c d e", "a b c d e f a"];
const firstBlast = res => res.frames.find(f => f.kind === "match" || f.kind === "ability" || f.kind === "rainbow" || f.kind === "combo");
const validTile = x => !x || x.n === undefined || (x.sp === 0 && x.t >= 0 && x.n >= 0 && x.n <= 9 && Number.isInteger(x.n));

console.log("1) Ana içerik: rakam yok, karelerde yeni alan yok");
{
  let digitCells = 0, digitFrames = 0, seqKeys = 0;
  for (const cal of LEVELS.filter((_, k) => k % 8 === 0)) {
    const rand = E.mulberry32(500 + cal.level), s = E.createState(LG.specFor(cal.level, cal), { rand });
    ok(s.num === null, "seviye " + cal.level + ": sayı ayarı kapalı");
    while (s.moves > 0) {
      const m = S.chooseMove(s, "greedy", rand); if (!m) break;
      const res = E.applyMove(s, m, true);
      for (const f of res.frames) { if ("digits" in f) digitFrames++; if (f.grid) for (const x of f.grid) if (x && "n" in x) digitCells++; }
      for (const x of s.grid) if (x && "n" in x) digitCells++;
    }
    if (s.seqPos !== 0) seqKeys++;
  }
  const d = LG.dailySpec("2026-12-11"), s = E.createState(d, { rand: E.mulberry32(d.seed) });
  for (let k = 0; k < 10 && s.moves > 0; k++) { const m = S.chooseMove(s, "greedy", s.rand); if (!m) break; E.applyMove(s, m, false); }
  for (const x of s.grid) if (x && "n" in x) digitCells++;
  ok(digitCells === 0, "ana seviye/günlük tahtalarında rakamlı taş yok (" + digitCells + ")");
  ok(digitFrames === 0, "ana seviye karelerinde 'digits' alanı yok (" + digitFrames + ")");
  ok(seqKeys === 0, "ana seviyelerde dizi imleci kıpırdamaz");
}

console.log("2) Kule spec'leri");
{
  ok(LG.towerSpec(0) === null && LG.towerSpec(6) === null, "yalnızca kat 1–5 açık");
  for (let k = 1; k <= 5; k++) {
    const sp = LG.towerSpec(k);
    ok(sp.tower && sp.floor === k && sp.rule === null, "kat " + k + ": kule, BOSS kuralı yok");
    ok(JSON.stringify(sp.goal.seq) === JSON.stringify(LG.PI_DIGITS.slice(0, k + 2)), "kat " + k + ": π'nin ilk " + (k + 2) + " basamağı");
    ok(sp.numbers.rate === 0.25 && LG.towerUnlockLevel(k) === 7 * k, "kat " + k + ": %25 rakam, açılış seviye " + 7 * k);
    ok(JSON.stringify(sp.palette) === JSON.stringify(LG.paletteFor(7 * k)), "kat " + k + ": palet ilgili BOSS'tan");
  }
  ok(JSON.stringify(LG.PI_DIGITS) === "[3,1,4,1,5,9,2,6]", "π basamakları");
}

console.log("3) Başlangıç tahtası: oran, garanti, geçerlilik");
{
  let tiles = 0, digits = 0, firstIsWanted = 0, boards = 0, hasWanted = 0, bad = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const s = E.createState(LG.towerSpec(1 + seed % 5), { rand: E.mulberry32(seed) });
    boards++;
    const first = s.grid.find(x => x && x.n !== undefined);
    if (first && first.n === 3) firstIsWanted++;
    if (s.grid.some(x => x && x.n === 3)) hasWanted++;
    for (const x of s.grid) { if (!validTile(x)) bad++; if (x && x.sp === 0 && x.t >= 0) { tiles++; if (x.n !== undefined) digits++; } }
  }
  const rate = digits / tiles;
  ok(rate > 0.22 && rate < 0.28, "rakam oranı ≈ %25 (" + (100 * rate).toFixed(1) + "%)");
  ok(firstIsWanted === boards, "konum sırasıyla ilk rakamlı taş hep sıradaki rakam (garanti) " + firstIsWanted + "/" + boards);
  ok(hasWanted === boards, "başlangıçta sıradaki rakam hep tahtada");
  ok(bad === 0, "rakam yalnızca normal taşlarda, 0–9 tamsayı");
}

console.log("4) Aynı karede konum sırası: '1 sonra 3' bir, '3 sonra 1' iki adım");
{
  // satır 0: a a b a … → (0,2)↔(0,3) takası a a a üçlüsü yapar: kareler 0,1,2
  const rowA = (d0, d1, d3) => ["a:" + d0 + " a:" + d1 + " b a" + (d3 !== undefined ? ":" + d3 : "") + " e f a", ...FILL.slice(1)];
  {
    const s = board(rowA(1, 3)), res = E.applyMove(s, { kind: "swap", a: 2, b: 3 }, false), f = firstBlast(res);
    ok(res.valid && f.kind === "match", "takas geçerli, eşleşme karesi");
    ok(JSON.stringify(f.digits) === JSON.stringify([{ i: 0, n: 1, ok: false }, { i: 1, n: 3, ok: true }]), "1 (yanlış) → 3 (doğru): " + JSON.stringify(f.digits));
  }
  {
    const s = board(rowA(3, 1)), res = E.applyMove(s, { kind: "swap", a: 2, b: 3 }, false), f = firstBlast(res);
    ok(f.digits.map(d => d.ok).join() === "true,true", "3 → 1 aynı karede iki adım");
    ok(s.seqPos >= 2, "imleç ≥ 2");
  }
  {  // takasla gelen taşın rakamı da sayılır ve dizi tek hamlede biter
    const s = board(rowA(3, 1, 4)), res = E.applyMove(s, { kind: "swap", a: 2, b: 3 }, false), f = firstBlast(res);
    ok(f.digits.length === 3 && f.digits.every(d => d.ok), "3·1·4 tek karede: " + JSON.stringify(f.digits));
    ok(E.isWon(s) && E.progress(s).have === 3 && E.progress(s).need === 3, "dizi tamam → kazanıldı");
    ok(E.starsFor(s) === 3, "yıldız kalan hamleye göre (19 kaldı → 3)");
    ok(E.wantedDigit(s) === -1, "tamamlanınca sıradaki rakam yok");
  }
}

console.log("5) Kilitli rakamlı taş: kafes kırılması saymaz, sonra patlayınca sayar");
{
  const s = board(["a a!:3 b a e f a", ...FILL.slice(1)]);
  const res = E.applyMove(s, { kind: "swap", a: 2, b: 3 }, true), f = firstBlast(res);
  ok(f.unlocked.includes(1) && !f.removed.includes(1), "kilit açıldı, taş yerinde");
  ok(!f.digits.some(d => d.i === 1), "kafes kırılması rakam saymadı");
  ok(f.grid[1].n === 3 && !f.grid[1].lock, "rakam kilidi açılan taşın üzerinde kaldı");
  const t = board(["c a:3 a b a e f", ...FILL.slice(1)]);       // (0,3)↔(0,4): a a a → 1,2,3
  const r2 = E.applyMove(t, { kind: "swap", a: 3, b: 4 }, false), f2 = firstBlast(r2);
  ok(f2.digits.some(d => d.i === 1 && d.n === 3 && d.ok), "kilitsiz rakamlı taş patlayınca sayıldı");
}

console.log("6) 4'lü eşleşmede özel taşa dönüşen rakamlı taş: rakam patlamış sayılır");
{
  // satır 0: a a b a e f a, satır 1 sütun 2 = a:3 → (0,2)↔(1,2) takası satır 0'da a a a a (4'lü) yapar
  const s = board(["a a b a e f a", "c d a:3 f a b c", ...FILL.slice(2)]);
  const res = E.applyMove(s, { kind: "swap", a: 2, b: 9 }, false), f = firstBlast(res);
  ok(f.created.length === 1 && f.created[0].sp === E.SP_CHAR, "özel taş oluştu");
  const pos = f.created[0].i;
  ok(f.digits.some(d => d.i === 2 && d.n === 3 && d.ok), "dönüşen taşın rakamı sayıldı: " + JSON.stringify(f.digits) + " @" + pos);
  ok(res.frames.every(fr => !fr.created || fr.created.every(c => !("n" in c))), "özel taş rakamsız doğar");
  // hamle sonu: hiçbir özel/gökkuşağı/kaya rakam taşımaz
  ok(s.grid.every(validTile), "tahtada geçersiz rakamlı taş yok");
}

console.log("7) Yanlış rakam: ceza yok; gökkuşağı rengi silince rakamlar konum sırasıyla");
{
  const s = board(["a:9 a:9 b a e f a", ...FILL.slice(1)]);
  const before = s.moves, res = E.applyMove(s, { kind: "swap", a: 2, b: 3 }, false), f = firstBlast(res);
  ok(f.digits.every(d => !d.ok) && s.moves === before - 1, "yanlış rakam sayılmadı, hamle cezası yok");
  ok(s.digitsPopped >= 2, "patlayan rakam sayacı işledi");
  // gökkuşağı + 'a' takası: tüm 'a'lar silinir; 'a' taşları 3 ve 1 rakamı taşıyor, konumları 40 ve 7
  const r = board(["* a b c d e f", "c d e f a:1 b c", ...FILL.slice(2)]);
  r.grid[40] = { t: 0, sp: 0, n: 3 };
  const rr = E.applyMove(r, { kind: "swap", a: 0, b: 1 }, false), fr = firstBlast(rr);
  ok(fr.kind === "rainbow", "gökkuşağı karesi");
  const order = fr.digits.map(d => d.i);
  ok(order.join() === order.slice().sort((x, y) => x - y).join(), "aynı karede konum sırası: " + order.join());
  ok(fr.digits.find(d => d.i === 11).ok === false && fr.digits.find(d => d.i === 40).ok === true, "11'deki 1 önce (yanlış), 40'taki 3 sonra (doğru)");
}

console.log("8) Takılma önleme: sıradaki rakam tahtada yoksa ilk düşen rakamlı taş garanti o rakam");
{
  let checked = 0, good = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const s = E.createState(LG.towerSpec(3), { rand: E.mulberry32(seed * 7) });
    for (const x of s.grid) if (x) delete x.n;                       // tahtada hiç rakam yok
    const want = E.wantedDigit(s);
    const m = E.legalMoves(s).find(mv => mv.kind === "swap"); if (!m) continue;
    const res = E.applyMove(s, m, true);
    const fall = res.frames.find(f => f.kind === "fall"); if (!fall) continue;
    // ilk düşüş karesinde: patlamadan geçen rakam yok → yeni gelen ilk rakamlı taş (düşüş sırası: sütun, alttan üste)
    const fresh = []; for (let c = 0; c < 7; c++) for (let r = 6; r >= 0; r--) { const x = fall.grid[r * 7 + c]; if (x && x.n !== undefined) fresh.push(x.n); }
    if (!fresh.length) continue;
    checked++; if (fresh.includes(want)) good++;
  }
  ok(checked > 100 && good === checked, "sıradaki rakam ilk düşüşte geldi: " + good + "/" + checked);
  // boost: tahtada varken sıradaki rakamın payı ≈ 0.35 + 0.65·0.1 ≈ %41.5
  let n = 0, w = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const s = E.createState(LG.towerSpec(5), { rand: E.mulberry32(seed + 77) });
    const want = E.wantedDigit(s);
    const ds = s.grid.filter(x => x && x.n !== undefined).slice(1).map(x => x.n);  // ilki garanti, hariç
    n += ds.length; w += ds.filter(d => d === want).length;
  }
  ok(w / n > 0.36 && w / n < 0.47, "sıradaki rakam payı ≈ %41.5 (" + (100 * w / n).toFixed(1) + "%)");
}

console.log("9) Belirlenimcilik ve sunucu tekrar oynatması");
{
  for (let k = 1; k <= 5; k++) {
    const spec = LG.towerSpec(k), seed = 1234 + k;
    const rand = E.mulberry32(seed), s = E.createState(spec, { rand }), moves = [], frames = [];
    while (s.moves > 0 && !E.isWon(s)) {
      const m = S.chooseMove(s, "greedy", E.mulberry32(seed * 3 + moves.length)); if (!m) break;
      moves.push(m); frames.push(JSON.stringify(E.applyMove(s, m, false).frames));
    }
    // sunucu: yalnızca tohum + hamle listesi
    const r = E.createState(spec, { rand: E.mulberry32(seed) }); let same = true, valid = true;
    moves.forEach((m, n) => { const res = E.applyMove(r, m, false); valid = valid && res.valid; if (JSON.stringify(res.frames) !== frames[n]) same = false; });
    ok(valid && same && r.seqPos === s.seqPos && r.score === s.score && E.isWon(r) === E.isWon(s), "kat " + k + ": tekrar oynatma birebir (" + moves.length + " hamle, imleç " + r.seqPos + ")");
  }
}

console.log("10) Bot tahmini (previewMove.seq) ve kat başına geçilebilirlik (kalibrasyon öncesi kaba ölçü)");
{
  const s = board(["a:3 a:1 b a:4 e f a", ...FILL.slice(1)]);
  const pv = E.previewMove(s, { kind: "swap", a: 2, b: 3 });
  ok(pv.seq === 3, "takaslı konumda dizi kazancı 3 (" + pv.seq + ")");
  const pv2 = E.previewMove(board(["a:1 a:3 b a e f a", ...FILL.slice(1)]), { kind: "swap", a: 2, b: 3 });
  ok(pv2.seq === 1, "1→3 sırası tahminde de 1 adım (" + pv2.seq + ")");
  const rates = [];
  for (let k = 1; k <= 5; k++) {
    const spec = LG.towerSpec(k), rand = E.mulberry32(99 + k); let win = 0, G = 120, left = 0, invariant = true;
    for (let g = 0; g < G; g++) {
      const st = E.createState(spec, { rand, upgrades: S.upgradesFor(k) });
      while (st.moves > 0 && !E.isWon(st)) {
        const m = S.chooseMove(st, "greedy", rand); if (!m) break; E.applyMove(st, m, false);
        if (!st.grid.every(validTile)) invariant = false;
      }
      if (E.isWon(st)) { win++; left += st.moves; }
    }
    ok(invariant, "kat " + k + ": oyun boyunca rakam değişmezleri korundu");
    ok(win > 0, "kat " + k + ": iyi bot diziyi tamamlayabiliyor");
    rates.push("kat " + k + " %" + Math.round(100 * win / G) + " (ort. kalan " + (win ? (left / win).toFixed(1) : "-") + ")");
  }
  console.log("   " + rates.join(" · "));
}

console.log("11) Kalibre kat verisi (tools/tower.json)");
{
  const TW = require("./tower.json");
  ok(TW.length === LG.TOWER_OPEN, "5 kat kalibre edildi");
  TW.forEach((r, j) => {
    const k = j + 1, sp = LG.towerSpec(k, r);
    ok(r.floor === k && r.digits === k + 2 && sp.goal.seq.length === k + 2, "kat " + k + ": " + r.digits + " basamak");
    ok(sp.moves === r.moves && sp.stars.m2 === r.m2 && sp.stars.m3 === r.m3, "kat " + k + ": spec kalibre değerleri kullanıyor (" + r.moves + " hamle)");
    ok(r.moves >= 6 && r.moves <= 40 && r.m2 >= 1 && r.m3 > r.m2 && r.m3 < r.moves, "kat " + k + ": hamle ve yıldız eşikleri tutarlı");
    ok(Math.abs(r.check.greedy - r.target) < 0.08, "kat " + k + ": doğrulama hedefe yakın (hedef %" + Math.round(100 * r.target) + ", ölçülen %" + (100 * r.check.greedy).toFixed(1) + ")");
  });
  ok(TW.every((r, j) => j === 0 || r.check.greedy <= TW[j - 1].check.greedy + 0.01), "katlar yukarı çıktıkça zorlaşıyor");
}

console.log("\nSonuç: " + pass + " geçti, " + fail + " kaldı");
process.exit(fail ? 1 : 0);
