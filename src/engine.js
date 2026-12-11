/* Pi Puzzle Party — oyun motoru (alan katmanı)
 * Arayüzden tamamen bağımsızdır: DOM, zamanlayıcı ya da Math.random kullanmaz.
 * Tüm rastgelelik state.rand üzerinden gelir (günün bulmacası ve simülasyon için tekrarlanabilir).
 * Hem tarayıcıda (window.PiEngine) hem Node'da (require) çalışır; oyun ve simülasyon bu tek motoru paylaşır.
 *
 * Hücre modeli
 *   normal taş      {t:0..9, sp:0}            t = karakter/renk
 *   kilitli taş     {t:0..9, sp:0, lock:true}  takas edilemez; vurulunca kilit açılır, taş kalır
 *   özel taş        {t:0..9, sp:1}            4'lü eşleşme; dokununca/takasla karakter gücü
 *   gökkuşağı π     {t:-1,   sp:2}            5'li eşleşme; takaslandığı rengin tamamını siler
 *   kaya            {t:-2,   sp:0, hp:1..2}   eşleşmez, takas edilmez; yanındaki eşleşme ya da güç kırar
 * Zemin: state.ice[pos] = 0..2 buz katmanı (taşlardan bağımsız; o karede vuruş olunca 1 azalır)
 *
 * Sayı taşları (Matematik Kulesi) — YALNIZCA spec.numbers tanımlıysa:
 *   rakamlı taş     {t:0..9, sp:0, n:0..9}     yalnızca normal (kilitli olabilir) taşlarda; kaya/özel/gökkuşağı taşımaz
 *   Rakam, taş gerçekten patladığında (tahtadan silindiğinde) sayılır; kilit açılması yetmez.
 *   4'lü/5'li eşleşmede özel taşa dönüşen rakamlı taşın rakamı patlamış sayılır (özel taş rakamsız doğar).
 *   π Dizisi hedefi {type:'sequence', seq:[…]}: imleç s.seqPos; patlayan rakam seq[seqPos] ise ilerler.
 *   İşleme sırası: kareler oluş sırasıyla, aynı karede konum (satır-sütun) sırasıyla — sunucuda birebir tekrarlanır.
 * Değişmezlik: spec.numbers yoksa motor tek bir fazla rand() çağrısı yapmaz, hücre ve karelere yeni alan eklemez
 * (kanıt: tools/fingerprint.js).
 */
(function (root) {
  "use strict";

  const SIZE = 7, N = SIZE * SIZE;
  const STONE = -2, RAINBOW = -1;
  const SP_NONE = 0, SP_CHAR = 1, SP_RAINBOW = 2;
  const MAX_LEVEL = 4;                      // yükseltme 1..3, kombo +1 => 4

  const idx = (r, c) => r * SIZE + c;
  const rowOf = i => (i / SIZE) | 0;
  const colOf = i => i % SIZE;
  const inb = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Hücre yüklemleri ----------
  const isStone = x => !!x && x.t === STONE;
  const isSpecial = x => !!x && x.sp > SP_NONE;
  const matchable = x => !!x && x.sp === SP_NONE && x.t >= 0;
  const swappable = x => !!x && !x.lock && x.t !== STONE;

  // ---------- Durum ----------
  /**
   * spec: { palette:[karakter tipleri] (yoksa 0..colors-1), colors, moves, goal:{type:'score'|'collect'|'ice', value?, t?, amount?},
   *         locks, stones, stoneHp, ice:[N], rule:{stoneEvery}|null }
   * opts: { rand, upgrades:[10] (1..3) }
   */
  function createState(spec, opts) {
    const s = {
      spec, palette: (spec.palette && spec.palette.length) ? spec.palette.slice() : [...Array(spec.colors).keys()],
      moves: spec.moves,
      movesUsed: 0, bonusTotal: 0, netNeed: 0,
      score: 0, collected: new Array(10).fill(0), stonesBroken: 0,
      grid: new Array(N).fill(null),
      ice: spec.ice && spec.ice.length === N ? spec.ice.slice() : new Array(N).fill(0),
      rand: opts.rand,
      upg: (opts.upgrades || []).slice(),
      rainbowsMade: 0, combosMade: 0,
      num: spec.numbers ? { rate: spec.numbers.rate, boost: spec.numbers.boost || 0 } : null,
      seqPos: 0, digitsPopped: 0
    };
    s.colors = s.palette.length;
    for (let t = 0; t < 10; t++) if (!s.upg[t]) s.upg[t] = 1;
    buildBoard(s);
    if (s.num) for (let i = 0; i < N; i++) rollDigit(s, s.grid[i]);   // başlangıç tahtası: konum sırasıyla
    return s;
  }

  const rt = s => s.palette[Math.floor(s.rand() * s.palette.length)];

  // ---------- Sayı taşları (yalnızca kule: s.num !== null) ----------
  /** Sıradaki istenen rakam; dizi hedefi yoksa ya da tamamlandıysa -1 */
  function wantedDigit(s) {
    const g = s.spec.goal;
    return g && g.type === "sequence" && s.seqPos < g.seq.length ? g.seq[s.seqPos] : -1;
  }
  function boardHasDigit(s, d) { for (const x of s.grid) if (x && x.n === d) return true; return false; }
  /**
   * Normal taşa olasılıkla rakam verir (yerinde değiştirir). Takılma önleme:
   *   tahtada sıradaki rakam yoksa → rakamlı taş garanti o rakamdır
   *   varsa → boost olasılıkla sıradaki rakam, aksi halde 0–9 düzgün
   * Tüm çekilişler s.rand'dan: sunucuda tekrarlanabilir.
   */
  function rollDigit(s, x) {
    if (!x || x.sp !== SP_NONE || x.t < 0) return x;
    if (s.rand() >= s.num.rate) return x;
    const want = wantedDigit(s);
    if (want >= 0 && !boardHasDigit(s, want)) x.n = want;
    else if (want >= 0 && s.rand() < s.num.boost) x.n = want;
    else x.n = Math.floor(s.rand() * 10);
    return x;
  }
  /** Yeni düşen taş. Ana seviyelerde eskisiyle birebir: tek rt() çağrısı, {t, sp} */
  function newTile(s) { const x = { t: rt(s), sp: SP_NONE }; return s.num ? rollDigit(s, x) : x; }

  function buildBoard(s) {
    const g = s.grid, sp = s.spec;
    for (let attempt = 0; attempt < 200; attempt++) {
      for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
        let t;
        do { t = rt(s); }
        while ((c >= 2 && g[idx(r, c - 1)].t === t && g[idx(r, c - 2)].t === t) ||
               (r >= 2 && g[idx(r - 1, c)].t === t && g[idx(r - 2, c)].t === t));
        g[idx(r, c)] = { t, sp: SP_NONE };
      }
      const free = shuffled(s, [...Array(N).keys()]);
      let k = 0;
      for (let n = 0; n < (sp.stones || 0) && k < free.length; n++) g[free[k++]] = { t: STONE, sp: SP_NONE, hp: sp.stoneHp || 1 };
      for (let n = 0; n < (sp.locks || 0) && k < free.length; n++) g[free[k++]].lock = true;
      if (findRuns(g).length === 0 && hasAnyMove(s)) return;
    }
  }

  function shuffled(s, arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(s.rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  // ---------- Eşleşme ----------
  function findRuns(g) {
    const runs = [];
    for (let r = 0; r < SIZE; r++) {
      let start = 0;
      for (let c = 1; c <= SIZE; c++) {
        const cur = c < SIZE ? g[idx(r, c)] : null, prev = g[idx(r, c - 1)];
        if (!(matchable(cur) && matchable(prev) && cur.t === prev.t)) {
          const len = c - start;
          if (len >= 3 && matchable(prev)) { const cells = []; for (let k = start; k < c; k++) cells.push(idx(r, k)); runs.push({ cells, len, t: prev.t }); }
          start = c;
        }
      }
    }
    for (let c = 0; c < SIZE; c++) {
      let start = 0;
      for (let r = 1; r <= SIZE; r++) {
        const cur = r < SIZE ? g[idx(r, c)] : null, prev = g[idx(r - 1, c)];
        if (!(matchable(cur) && matchable(prev) && cur.t === prev.t)) {
          const len = r - start;
          if (len >= 3 && matchable(prev)) { const cells = []; for (let k = start; k < r; k++) cells.push(idx(k, c)); runs.push({ cells, len, t: prev.t }); }
          start = r;
        }
      }
    }
    return runs;
  }

  function swapIn(g, a, b) { const x = g[a]; g[a] = g[b]; g[b] = x; }
  const adjacent = (a, b) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;

  function hasAnyMove(s) {
    const g = s.grid;
    for (let i = 0; i < N; i++) {
      if (isSpecial(g[i])) return true;
      if (!swappable(g[i])) continue;
      const r = rowOf(i), c = colOf(i);
      for (const j of [c < SIZE - 1 ? i + 1 : -1, r < SIZE - 1 ? i + SIZE : -1]) {
        if (j < 0 || !swappable(g[j])) continue;
        swapIn(g, i, j); const ok = findRuns(g).length > 0; swapIn(g, i, j);
        if (ok) return true;
      }
    }
    return false;
  }

  /** Geçerli hamleler: {kind:'tap',i} | {kind:'swap',a,b} */
  function legalMoves(s) {
    const g = s.grid, out = [];
    for (let i = 0; i < N; i++) {
      if (isSpecial(g[i])) out.push({ kind: "tap", i });
      if (!swappable(g[i])) continue;
      const r = rowOf(i), c = colOf(i);
      for (const j of [c < SIZE - 1 ? i + 1 : -1, r < SIZE - 1 ? i + SIZE : -1]) {
        if (j < 0 || !swappable(g[j])) continue;
        if (isSpecial(g[i]) || isSpecial(g[j])) { out.push({ kind: "swap", a: i, b: j }); continue; }
        swapIn(g, i, j); const ok = findRuns(g).length > 0; swapIn(g, i, j);
        if (ok) out.push({ kind: "swap", a: i, b: j });
      }
    }
    return out;
  }

  // ---------- Yetenek alanları (10 karakter × 4 kademe) ----------
  function addRect(S, r0, r1, c0, c1) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inb(r, c)) S.add(idx(r, c)); }
  function addRow(S, r) { if (r >= 0 && r < SIZE) for (let c = 0; c < SIZE; c++) S.add(idx(r, c)); }
  function addCol(S, c) { if (c >= 0 && c < SIZE) for (let r = 0; r < SIZE; r++) S.add(idx(r, c)); }
  function addPlus(S, r, c, rad) { for (let k = -rad; k <= rad; k++) { if (inb(r, c + k)) S.add(idx(r, c + k)); if (inb(r + k, c)) S.add(idx(r + k, c)); } }
  function addDiamond(S, r, c, rad) { for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) if (Math.abs(dr) + Math.abs(dc) <= rad && inb(r + dr, c + dc)) S.add(idx(r + dr, c + dc)); }
  function addDiag(S, r, c, w) {
    for (let k = -SIZE; k <= SIZE; k++) for (let d = -w; d <= w; d++) {
      if (inb(r + k, c + k + d)) S.add(idx(r + k, c + k + d));
      if (inb(r + k, c - k + d)) S.add(idx(r + k, c - k + d));
    }
  }
  function colorCounts(s) {
    const cnt = new Array(10).fill(0);
    for (const x of s.grid) if (x && x.sp === SP_NONE && x.t >= 0) cnt[x.t]++;
    return cnt;
  }
  function topColors(s, exclude) {
    const cnt = colorCounts(s);
    return cnt.map((n, t) => ({ n, t })).filter(o => o.n > 0 && o.t !== exclude).sort((a, b) => b.n - a.n).map(o => o.t);
  }
  function addColor(S, s, color) { s.grid.forEach((x, k) => { if (x && x.sp === SP_NONE && x.t === color) S.add(k); }); }

  /** Karakter gücünün etkilediği kareler. preview=true iken rastgelelik kullanılmaz (bot tahmini). */
  function abilityCells(s, t, L, i, preview) {
    const r = rowOf(i), c = colOf(i), S = new Set([i]);
    let bonus = 0;
    switch (t) {
      case 0: { // Sinirli — Çapraz Patlama: 3×3 → 4×4 → 5×5 → 7×7
        const lo = [-1, -1, -2, -3][L - 1], hi = [1, 2, 2, 3][L - 1];
        addRect(S, r + lo, r + hi, c + lo, c + hi); break;
      }
      case 1: { // Mutlu — Renk Şenliği: rastgele 1 renk (+3×3) → 2 renk (+3×3)
        const present = topColors(s, 1), n = L >= 3 ? 2 : 1;
        const pick = preview ? present.slice(0, n) : shuffled(s, present.slice()).slice(0, n);
        pick.forEach(col => addColor(S, s, col));
        if (L === 2 || L === 4) addRect(S, r - 1, r + 1, c - 1, c + 1);
        break;
      }
      case 2: { // Uykulu — Dinlenme: sütun +1 → +2 → sütun+satır +2 → 3 sütun+satır +3
        addCol(S, c); bonus = L >= 2 ? 2 : 1;
        if (L >= 3) addRow(S, r);
        if (L >= 4) { addCol(S, c - 1); addCol(S, c + 1); bonus = 3; }
        break;
      }
      case 3: { // Şaşkın — Kaos: dağınık 9 → 13 → 18 → 26 taş
        const n = [9, 13, 18, 26][L - 1];
        const pool = []; s.grid.forEach((x, k) => { if (x && k !== i) pool.push(k); });
        (preview ? pool : shuffled(s, pool)).slice(0, n).forEach(k => S.add(k));
        break;
      }
      case 4: { // Havalı — Işın: satır+sütun → +3×3 → 3 satır+3 sütun → tüm tahta
        if (L === 1) { addRow(S, r); addCol(S, c); }
        else if (L === 2) { addRow(S, r); addCol(S, c); addRect(S, r - 1, r + 1, c - 1, c + 1); }
        else if (L === 3) { for (let d = -1; d <= 1; d++) { addRow(S, r + d); addCol(S, c + d); } }
        else addRect(S, 0, SIZE - 1, 0, SIZE - 1);
        break;
      }
      case 6: { // Kararlı — Çapraz Işın: X → X+3×3 → kalın X+3×3 → kalın X+satır+sütun
        addDiag(S, r, c, 0);
        if (L >= 2) addRect(S, r - 1, r + 1, c - 1, c + 1);
        if (L >= 3) addDiag(S, r, c, 1);
        if (L >= 4) { addRow(S, r); addCol(S, c); }
        break;
      }
      case 7: { // Dâhi — Akıllı Süpürme: en kalabalık renk → +3×3 → ilk 2 renk → ilk 3 renk
        const n = [1, 1, 2, 3][L - 1];
        topColors(s, -99).slice(0, n).forEach(col => addColor(S, s, col));
        if (L === 2) addRect(S, r - 1, r + 1, c - 1, c + 1);
        break;
      }
      case 8: { // Hayalet — Yok Oluş: elmas r2 +2 → r3 +2 → r3 +3 → r4 +3
        addDiamond(S, r, c, [2, 3, 3, 4][L - 1]); bonus = [2, 2, 3, 3][L - 1]; break;
      }
      case 9: { // Bilge — Büyük Bilgelik: satır+sütun+4×4 → +5×5 → 3'lü satır/sütun+5×5 → tüm tahta
        if (L >= 4) { addRect(S, 0, SIZE - 1, 0, SIZE - 1); break; }
        if (L === 3) { for (let d = -1; d <= 1; d++) { addRow(S, r + d); addCol(S, c + d); } }
        else { addRow(S, r); addCol(S, c); }
        if (L === 1) addRect(S, r - 2, r + 1, c - 2, c + 1); else addRect(S, r - 2, r + 2, c - 2, c + 2);
        break;
      }
      default: { // 5 Aşık — Aşk Dalgası: artı r2 → r3 → r3+3×3 → r6+3×3
        addPlus(S, r, c, [2, 3, 3, 6][L - 1]);
        if (L >= 3) addRect(S, r - 1, r + 1, c - 1, c + 1);
      }
    }
    return { cells: S, bonus };
  }

  const levelOf = (s, t, plus) => Math.min(MAX_LEVEL, (s.upg[t] || 1) + (plus || 0));

  /** Bir aktivasyonun (dokunma / takas / kombo) etkilediği kareler — durumu değiştirmez (takas hariç; çağıran geri alır). */
  function activationPlan(s, move, preview) {
    const g = s.grid;
    if (move.kind === "tap") {
      const x = g[move.i];
      if (x.sp === SP_RAINBOW) {
        const col = topColors(s, -99)[0]; const S = new Set([move.i]);
        if (col !== undefined) addColor(S, s, col);
        return { kind: "rainbow", cells: S, bonus: 0, fx: { t: RAINBOW, i: move.i, color: col } };
      }
      const L = levelOf(s, x.t, 0), a = abilityCells(s, x.t, L, move.i, preview);
      return { kind: "ability", cells: a.cells, bonus: a.bonus, fx: { t: x.t, i: move.i, L } };
    }
    // takas sonrası konumlar: A artık b'de, B artık a'da
    const a = move.a, b = move.b, A = g[b], B = g[a];
    if (isSpecial(A) && isSpecial(B)) {
      if (A.sp === SP_RAINBOW && B.sp === SP_RAINBOW) {
        const S = new Set(); addRect(S, 0, SIZE - 1, 0, SIZE - 1);
        return { kind: "combo", cells: S, bonus: 0, fx: { t: RAINBOW, i: b, combo: [RAINBOW, RAINBOW] } };
      }
      if (A.sp === SP_RAINBOW || B.sp === SP_RAINBOW) {
        const ch = A.sp === SP_CHAR ? A : B, chPos = A.sp === SP_CHAR ? b : a;
        const L = levelOf(s, ch.t, 0), S = new Set([a, b]); let bonus = 0;
        const targets = []; g.forEach((x, k) => { if (x && x.sp === SP_NONE && x.t === ch.t) targets.push(k); });
        targets.push(chPos);
        for (const p of targets) { const r = abilityCells(s, ch.t, L, p, preview); r.cells.forEach(k => S.add(k)); bonus += r.bonus; }
        return { kind: "combo", cells: S, bonus: Math.min(bonus, 6), fx: { t: ch.t, i: b, combo: [RAINBOW, ch.t], targets } };
      }
      const LA = levelOf(s, A.t, 2), LB = levelOf(s, B.t, 2);      // kombo: iki güç de +2 kademe
      const ra = abilityCells(s, A.t, LA, b, preview), rb = abilityCells(s, B.t, LB, a, preview);
      const S = new Set([...ra.cells, ...rb.cells]);
      return { kind: "combo", cells: S, bonus: ra.bonus + rb.bonus, fx: { t: A.t, i: b, combo: [A.t, B.t], L: LA } };
    }
    const sp = isSpecial(A) ? A : B, spPos = isSpecial(A) ? b : a, partner = isSpecial(A) ? B : A;
    if (sp.sp === SP_RAINBOW) {
      const S = new Set([spPos]); addColor(S, s, partner.t);
      return { kind: "rainbow", cells: S, bonus: 0, fx: { t: RAINBOW, i: spPos, color: partner.t } };
    }
    const L = levelOf(s, sp.t, 0), r = abilityCells(s, sp.t, L, spPos, preview);
    return { kind: "ability", cells: r.cells, bonus: r.bonus, fx: { t: sp.t, i: spPos, L } };
  }

  // ---------- Vuruş uygulama ----------
  const MUL = { match: 10, ability: 15, rainbow: 15, chain: 15, combo: 20 };

  function snapshot(s) { return { grid: s.grid.map(x => x ? Object.assign({}, x) : null), ice: s.ice.slice() }; }

  /**
   * Kareler kümesine vuruş uygular (yer çekimi yok). Kare (frame) olayını kaydeder.
   * opts: {kind, chain, fx, exclude:Set(aktive eden özel taşlar), adjacentStoneDamage, created:[{i,t,sp}]}
   */
  function blast(s, ctx, cells, opts) {
    const g = s.grid, removed = [], unlocked = [], stonesHit = [], stonesBroken = [], iceHit = [], queued = [], popped = [];
    const iceable = new Set();
    const stoneTargets = new Set();
    for (const p of cells) { if (isStone(g[p])) stoneTargets.add(p); }
    if (opts.adjacentStoneDamage) {
      for (const p of cells) {
        if (isStone(g[p])) continue;
        const r = rowOf(p), c = colOf(p);
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inb(r + dr, c + dc) && isStone(g[idx(r + dr, c + dc)])) stoneTargets.add(idx(r + dr, c + dc));
      }
    }
    for (const p of stoneTargets) {
      const x = g[p]; x.hp -= 1;
      if (x.hp <= 0) { g[p] = null; stonesBroken.push(p); iceable.add(p); s.stonesBroken++; }
      else stonesHit.push(p);
    }
    for (const p of cells) {
      const x = g[p];
      if (!x || isStone(x)) continue;
      if (x.lock) { x.lock = false; unlocked.push(p); iceable.add(p); continue; }
      if (x.sp > SP_NONE && !(opts.exclude && opts.exclude.has(p))) queued.push({ i: p, t: x.t, sp: x.sp });
      if (x.t >= 0) s.collected[x.t]++;
      if (x.n !== undefined) popped.push(p, x.n);
      g[p] = null; removed.push(p); iceable.add(p);
    }
    for (const p of iceable) if (s.ice[p] > 0) { s.ice[p]--; iceHit.push(p); }
    const hits = removed.length + unlocked.length + stonesHit.length + stonesBroken.length;
    const delta = hits * MUL[opts.kind] * (opts.chain || 1);
    s.score += delta;
    const created = [];
    if (opts.created) for (const c of opts.created) if (!g[c.i]) { g[c.i] = { t: c.t, sp: c.sp }; created.push(c); if (c.sp === SP_RAINBOW) s.rainbowsMade++; }
    for (const q of queued) ctx.chainQueue.push(q);
    const fr = { kind: opts.kind, chain: opts.chain || 1, fx: opts.fx || null, cells: [...cells],
      removed, unlocked, stonesHit, stonesBroken, iceHit, created, score: delta, bonus: opts.bonus || 0 };
    if (s.num) fr.digits = countDigits(s, popped);
    if (ctx.record) Object.assign(fr, snapshot(s));
    ctx.frames.push(fr);
    return fr;
  }

  /** Bir karede patlayan rakamlar (popped: [konum, rakam, …]) konum sırasıyla diziye işlenir → [{i, n, ok}] */
  function countDigits(s, popped) {
    const list = [];
    for (let k = 0; k < popped.length; k += 2) list.push({ i: popped[k], n: popped[k + 1], ok: false });
    list.sort((a, b) => a.i - b.i);
    for (const d of list) { if (d.n === wantedDigit(s)) { d.ok = true; s.seqPos++; } s.digitsPopped++; }
    return list;
  }

  function addBonus(s, n) { if (n > 0) { s.moves += n; s.bonusTotal += n; } }

  function drainChain(s, ctx) {
    let guard = 0;
    while (ctx.chainQueue.length && guard++ < 200) {
      const q = ctx.chainQueue.shift();
      let cells, bonus = 0, fx;
      if (q.sp === SP_RAINBOW) {
        const col = topColors(s, -99)[0]; cells = new Set([q.i]); if (col !== undefined) addColor(cells, s, col);
        fx = { t: RAINBOW, i: q.i, color: col };
      } else {
        const L = levelOf(s, q.t, 0), a = abilityCells(s, q.t, L, q.i, false);
        cells = a.cells; bonus = a.bonus; fx = { t: q.t, i: q.i, L };
      }
      addBonus(s, bonus);
      blast(s, ctx, cells, { kind: "chain", fx, bonus, exclude: new Set([q.i]) });
    }
  }

  function gravity(s, ctx) {
    const g = s.grid;
    for (let c = 0; c < SIZE; c++) {
      let write = SIZE - 1;
      for (let r = SIZE - 1; r >= 0; r--) {
        const x = g[idx(r, c)];
        if (x) { g[idx(write, c)] = x; if (write !== r) g[idx(r, c)] = null; write--; }
      }
      for (let r = write; r >= 0; r--) g[idx(r, c)] = newTile(s);
    }
    const fr = { kind: "fall" };
    if (ctx.record) Object.assign(fr, snapshot(s));
    ctx.frames.push(fr);
  }

  function cascade(s, ctx) {
    let chain = 0;
    for (let guard = 0; guard < 60; guard++) {
      const runs = findRuns(s.grid);
      if (!runs.length) return;
      chain++;
      const cells = new Set(), created = [], usedPos = new Set();
      for (const run of runs) run.cells.forEach(p => cells.add(p));
      for (const run of runs) {
        if (run.len < 4) continue;
        const sp = run.len >= 5 ? SP_RAINBOW : SP_CHAR;
        const order = run.cells.slice().sort((p, q) => Math.abs(run.cells.indexOf(p) - (run.len >> 1)) - Math.abs(run.cells.indexOf(q) - (run.len >> 1)));
        const pos = order.find(p => !s.grid[p].lock && !usedPos.has(p));
        if (pos === undefined) continue;
        usedPos.add(pos);
        created.push({ i: pos, t: sp === SP_RAINBOW ? RAINBOW : run.t, sp });
      }
      blast(s, ctx, cells, { kind: "match", chain, adjacentStoneDamage: true, created });
      drainChain(s, ctx);
      gravity(s, ctx);
    }
  }

  function spawnStone(s, ctx) {
    const cand = [];
    s.grid.forEach((x, k) => { if (x && x.sp === SP_NONE && x.t >= 0 && !x.lock) cand.push(k); });
    if (!cand.length) return;
    const p = cand[Math.floor(s.rand() * cand.length)];
    s.grid[p] = { t: STONE, sp: SP_NONE, hp: 1 };
    const fr = { kind: "stone", cells: [p] };
    if (ctx.record) Object.assign(fr, snapshot(s));
    ctx.frames.push(fr);
  }

  function shuffleBoard(s, ctx) {
    const g = s.grid, movable = [];
    g.forEach((x, k) => { if (x && swappable(x)) movable.push(k); });
    for (let attempt = 0; attempt < 300; attempt++) {
      const tiles = shuffled(s, movable.map(k => g[k]));
      movable.forEach((k, n) => { g[k] = tiles[n]; });
      if (findRuns(g).length === 0 && hasAnyMove(s)) break;
      if (attempt > 150) movable.forEach(k => { if (g[k].sp === SP_NONE) g[k] = newTile(s); });
    }
    if (!hasAnyMove(s)) {           // son çare: bir kayayı özel taşa çevir (oyun kilitlenmesin)
      const k = g.findIndex(x => isStone(x) || (x && x.lock));
      if (k >= 0) g[k] = { t: 4, sp: SP_CHAR };
    }
    const fr = { kind: "shuffle" };
    if (ctx.record) Object.assign(fr, snapshot(s));
    ctx.frames.push(fr);
  }

  // ---------- Hamle ----------
  /** Hamleyi uygular. {valid, frames}. record=true iken her kareye tahta görüntüsü eklenir (arayüz için). */
  function applyMove(s, move, record) {
    const g = s.grid, ctx = { frames: [], chainQueue: [], record: !!record };
    if (s.moves <= 0) return { valid: false, frames: [] };
    if (move.kind === "tap") {
      if (!isSpecial(g[move.i])) return { valid: false, frames: [] };
    } else {
      if (!adjacent(move.a, move.b) || !swappable(g[move.a]) || !swappable(g[move.b])) return { valid: false, frames: [] };
      if (!isSpecial(g[move.a]) && !isSpecial(g[move.b])) {
        swapIn(g, move.a, move.b);
        if (!findRuns(g).length) { swapIn(g, move.a, move.b); return { valid: false, frames: [] }; }
        swapIn(g, move.a, move.b);
      }
    }
    s.moves--; s.movesUsed++;
    const need = s.movesUsed - s.bonusTotal; if (need > s.netNeed) s.netNeed = need;

    if (move.kind === "swap") {
      swapIn(g, move.a, move.b);
      const fr = { kind: "swap", a: move.a, b: move.b };
      if (ctx.record) Object.assign(fr, snapshot(s));
      ctx.frames.push(fr);
    }
    const activation = move.kind === "tap" || isSpecial(g[move.a]) || isSpecial(g[move.b]);
    if (activation) {
      const plan = activationPlan(s, move, false);
      const actors = move.kind === "tap" ? [move.i] : [move.a, move.b].filter(p => isSpecial(g[p]));
      if (plan.kind === "combo") s.combosMade++;
      addBonus(s, plan.bonus);
      blast(s, ctx, plan.cells, { kind: plan.kind, fx: plan.fx, bonus: plan.bonus, exclude: new Set(actors) });
      drainChain(s, ctx);
      gravity(s, ctx);
    }
    cascade(s, ctx);
    const k = s.spec.rule && s.spec.rule.stoneEvery;
    if (k && s.movesUsed % k === 0) spawnStone(s, ctx);
    if (!hasAnyMove(s)) shuffleBoard(s, ctx);
    return { valid: true, frames: ctx.frames };
  }

  /** Bot için hamlenin ilk dalga tahmini (durumu değiştirmez, rastgelelik kullanmaz). */
  function previewMove(s, move) {
    const g = s.grid, goal = s.spec.goal || { type: "score" };
    let cells, kind, c4 = 0, c5 = 0, bonus = 0, seq = 0;
    if (move.kind === "tap") {
      const p = activationPlan(s, move, true); cells = p.cells; kind = p.kind; bonus = p.bonus;
      if (s.num) seq = seqGain(s, cells);
    } else {
      swapIn(g, move.a, move.b);
      if (isSpecial(g[move.a]) || isSpecial(g[move.b])) {
        const p = activationPlan(s, move, true); cells = p.cells; kind = p.kind; bonus = p.bonus;
      } else {
        const runs = findRuns(g); cells = new Set(); kind = "match";
        for (const run of runs) { run.cells.forEach(k => cells.add(k)); if (run.len >= 5) c5++; else if (run.len >= 4) c4++; }
      }
      if (s.num) seq = seqGain(s, cells);
      swapIn(g, move.a, move.b);
    }
    let n = 0, ice = 0, target = 0, stones = 0, low = 0, specialsHit = 0;
    for (const p of cells) {
      const x = g[p]; if (!x) continue;
      n++; if (s.ice[p] > 0) ice++;
      if (isStone(x)) stones++;
      if (x.sp > 0) specialsHit++;
      if (goal.type === "collect" && x.t === goal.t && !x.lock) target++;
      low = Math.max(low, rowOf(p));
    }
    return { kind, n, ice, target, stones, c4, c5, bonus, low, specialsHit, seq };
  }

  /** İlk dalganın diziyi kaç adım ilerleteceği (durumu değiştirmez; kilitli taşlar patlamaz) */
  function seqGain(s, cells) {
    const g = s.grid, goal = s.spec.goal;
    if (!goal || goal.type !== "sequence") return 0;
    let k = s.seqPos;
    for (const p of [...cells].sort((a, b) => a - b)) {
      const x = g[p];
      if (x && !x.lock && x.n !== undefined && k < goal.seq.length && x.n === goal.seq[k]) k++;
    }
    return k - s.seqPos;
  }

  // ---------- Hedef ----------
  function iceLeft(s) { let n = 0; for (const v of s.ice) n += v; return n; }
  function progress(s) {
    const goal = s.spec.goal || { type: "score" };
    if (goal.type === "collect") return { have: Math.min(s.collected[goal.t], goal.amount), need: goal.amount };
    if (goal.type === "ice") { const total = s.spec.iceTotal || 1; return { have: total - iceLeft(s), need: total }; }
    if (goal.type === "sequence") return { have: Math.min(s.seqPos, goal.seq.length), need: goal.seq.length };
    return { have: Math.min(s.score, goal.value), need: goal.value };
  }
  function isWon(s) { const p = progress(s); return p.have >= p.need; }
  function isLost(s) { return !isWon(s) && s.moves <= 0; }
  function starsFor(s) {
    const st = s.spec.stars || {};
    const goal = s.spec.goal || { type: "score" };
    if (goal.type === "score") return s.score >= st.s3 ? 3 : s.score >= st.s2 ? 2 : 1;
    return s.moves >= st.m3 ? 3 : s.moves >= st.m2 ? 2 : 1;      // kalan hamle
  }

  const api = {
    SIZE, N, STONE, RAINBOW, SP_NONE, SP_CHAR, SP_RAINBOW, MAX_LEVEL,
    mulberry32, idx, rowOf, colOf, adjacent,
    isStone, isSpecial, matchable, swappable,
    createState, findRuns, hasAnyMove, legalMoves, applyMove, previewMove, abilityCells,
    progress, isWon, isLost, starsFor, iceLeft, colorCounts, wantedDigit
  };
  root.PiEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
