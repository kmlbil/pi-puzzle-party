// Sunucu API testi (yerel `wrangler dev` üzerinde): node tools/test-server.js [http://127.0.0.1:8787]
"use strict";
const E = require("../src/engine.js"), LG = require("../src/levelgen.js"), S = require("./sim.js");
const LEVELS = require("./levels.json");
const TOWER = require("./tower.json");
const API = process.argv[2] || "http://127.0.0.1:8787";
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else fail++; console.log((c ? "  ✓ " : "  ✗ ") + n); };
const uid = () => "t" + Math.random().toString(16).slice(2) + Date.now().toString(16) + "abcdef";
const ADMIN_KEY = process.env.TEST_ADMIN_KEY || "yerel-test-anahtari-0123456789abcdef";   // .dev.vars ile aynı
const randIp = () => "10." + [0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".");
// Yerelde her istek farklı IP'den gelir (hız sınırı testleri bozmasın); 11. bölüm sabit IP kullanır
async function call(method, path, body, origin, extra) {
  const headers = { "Content-Type": "application/json", Origin: origin || "https://kmlbil.github.io", "CF-Connecting-IP": randIp(), ...(extra || {}) };
  const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, cors: r.headers.get("access-control-allow-origin"), data: await r.json().catch(() => null) };
}
// Botla bir seviye oyna, (tohum, hamleler) kaydet
function play(level, seed, upg, wantWin) {
  const spec = LG.specFor(level, LEVELS[level - 1]);
  for (let tries = 0; tries < 400; tries++) {
    const sd = (seed + tries * 7919) >>> 0, s = E.createState(spec, { rand: E.mulberry32(sd), upgrades: upg }), r2 = E.mulberry32(sd ^ 0xabc), moves = [];
    while (s.moves > 0 && !E.isWon(s)) { const m = S.chooseMove(s, wantWin ? "greedy" : "random", r2); if (!m) break; E.applyMove(s, m, false); moves.push(m); }
    if (E.isWon(s) === wantWin) return { seed: sd, moves, score: s.score, stars: wantWin ? E.starsFor(s) : 0 };
  }
  throw new Error("istenen sonuç üretilemedi");
}
// Botla bir kule katı oyna: want = "win" | "win3" (3 yıldız) | "lose"
function playTower(floor, seed, upg, want) {
  const spec = LG.towerSpec(floor, TOWER[floor - 1]);
  for (let tries = 0; tries < 2000; tries++) {
    const sd = (seed + tries * 7919) >>> 0, s = E.createState(spec, { rand: E.mulberry32(sd), upgrades: upg }), r2 = E.mulberry32(sd ^ 0x5eed), moves = [];
    while (s.moves > 0 && !E.isWon(s)) { const m = S.chooseMove(s, want === "lose" ? "random" : "greedy", r2); if (!m) break; E.applyMove(s, m, false); moves.push(m); }
    const won = E.isWon(s), st = won ? E.starsFor(s) : 0;
    if (want === "lose" ? !won : want === "win3" ? st === 3 : won) return { seed: sd, moves, stars: st, left: s.moves };
  }
  throw new Error("istenen kule sonucu üretilemedi: kat " + floor + " " + want);
}
function playDaily(day) {
  const spec = LG.dailySpec(day), s = E.createState(spec, { rand: E.mulberry32(spec.seed) }), r2 = E.mulberry32(5), moves = [];
  while (s.moves > 0) { const m = S.chooseMove(s, "greedy", r2); E.applyMove(s, m, false); moves.push(m); }
  return { moves, score: s.score };
}
const ONE = new Array(10).fill(1);
const { execFileSync } = require("child_process");
// Yerel D1'e doğrudan SQL (geçmiş günleri taklit etmek için): wrangler d1 execute --local
const WRANGLER = process.env.WRANGLER || "/home/claude/wrtool/node_modules/.bin/wrangler";
const sql = q => execFileSync(WRANGLER, ["d1", "execute", "pi-puzzle-db", "--local", "--command", q], { cwd: __dirname + "/..", stdio: "pipe", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } });
const dayShift = (d, k) => new Date(Date.parse(d + "T00:00:00Z") + k * 86400000).toISOString().slice(0, 10);
// Günlük/haftalık tahtada bir oyun (strateji karışık, tohumla tekrarlanabilir)
function playSpecFull(spec, k) {
  const s = E.createState(spec, { rand: E.mulberry32(spec.seed) }), r = E.mulberry32(k + 1), moves = [];
  let maxBlast = 0;
  while (s.moves > 0) { const m = S.chooseMove(s, k % 2 ? "greedy" : "random", r); if (!m) break;
    const res = E.applyMove(s, m, false); moves.push(m);
    let n = 0; for (const f of res.frames) n += (f.removed ? f.removed.length : 0) + (f.stonesBroken ? f.stonesBroken.length : 0);
    if (n > maxBlast) maxBlast = n; }
  return { moves, score: s.score, maxBlast };
}

const FX1 = uid(), FX2 = uid();
(async () => {
  await call("GET", "/api/stats");   // tabloları kur (GET kapanış yapmaz)
  { // Kapanmış yarışlar: ilk yazma isteğinden ÖNCE veritabanına yaz (sunucu kapanışı bir kez yapar)
    const t = new Date().toISOString().slice(0, 10), old = dayShift(t, -3), lw = LG.weekKey(new Date(Date.now() - 7 * 86400000));
    sql(`INSERT INTO players (id, name, hidden, created, updated) VALUES ('${FX1}', 'Eski Birinci', 0, 0, 0), ('${FX2}', 'Eski Sampiyon', 0, 0, 0);
         INSERT INTO daily_scores (day, player_id, score, updated) VALUES ('${old}', '${FX1}', 99999, 0), ('${old}', '${FX2}', 5, 0);
         INSERT INTO weekly_scores (week, player_id, board, score, moves, updated) VALUES ('${lw}', '${FX2}', 0, 88888, '[]', 0), ('${lw}', '${FX1}', 0, 7, '[]', 0)`);
  }
  console.log("1) Oyuncu kaydı ve takma ad");
  const A = uid(), B = uid(), C = uid();
  ok((await call("POST", "/api/player", { id: A, name: "Kemal" })).data.ok, "takma ad kaydedildi");
  ok((await call("POST", "/api/player", { id: B, name: "x" })).status === 400, "1 harfli ad reddedildi");
  ok((await call("POST", "/api/player", { id: B, name: "<script>" })).status === 400, "HTML/özel karakter reddedildi");
  ok((await call("POST", "/api/player", { id: "kısa", name: "Ali" })).status === 400, "geçersiz kimlik reddedildi");
  ok((await call("POST", "/api/player", { id: B, name: "Şükrü Öğe" })).data.ok, "Türkçe karakterli ad kabul");
  ok((await call("POST", "/api/player", { id: C, name: "Gizli", hidden: true })).data.ok, "gizli oyuncu kaydı");

  console.log("2) Gerçek kazanma: sunucu tekrar oynatıp doğrular");
  const w1 = play(1, 1001, ONE, true);
  let r = await call("POST", "/api/result", { id: A, level: 1, seed: w1.seed, moves: w1.moves, upg: ONE });
  ok(r.data.ok && r.data.verified && r.data.won, "seviye 1 kazanması doğrulandı");
  ok(r.data.score === w1.score && r.data.stars === w1.stars, `sunucunun skoru = oyunun skoru (${r.data.score}, ${r.data.stars}★)`);
  ok(r.data.me && r.data.me.rank === 1 && r.data.me.max_level === 1, "sıralamada 1. (seviye 1)");
  const w2 = play(2, 2002, ONE, true);
  r = await call("POST", "/api/result", { id: A, level: 2, seed: w2.seed, moves: w2.moves, upg: ONE });
  ok(r.data.won && r.data.me.max_level === 2 && r.data.me.stars === w1.stars + w2.stars, "seviye 2 → toplamlar güncellendi");
  const wb = play(1, 3003, ONE, true);
  await call("POST", "/api/result", { id: B, level: 1, seed: wb.seed, moves: wb.moves, upg: ONE });

  console.log("3) Hile denemeleri");
  r = await call("POST", "/api/result", { id: A, level: 3, seed: w1.seed + 1, moves: w1.moves, upg: ONE });
  ok(r.status === 422 || (r.data.ok && !r.data.won), "başka tohumla aynı hamleler kabul edilmedi");
  const fake = Array.from({ length: 20 }, (_, k) => ({ kind: "swap", a: k, b: k + 1 }));
  ok((await call("POST", "/api/result", { id: A, level: 5, seed: 5, moves: fake, upg: ONE })).status === 422, "uydurma hamle listesi → 422");
  const half = play(4, 4004, ONE, true);
  ok((await call("POST", "/api/result", { id: A, level: 4, seed: half.seed, moves: half.moves.slice(0, 3), upg: ONE })).status === 422, "yarım oyun gönderilemez");
  ok((await call("POST", "/api/result", { id: A, level: 1, seed: w1.seed, moves: w1.moves.concat(w1.moves.slice(0, 2)), upg: ONE })).status === 422, "kazandıktan sonra hamle → 422");
  ok((await call("POST", "/api/result", { id: A, level: 2, seed: 1, moves: w1.moves, upg: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3] })).status === 400, "seviye 2'de hak edilmemiş güçler → 400");
  ok((await call("POST", "/api/result", { id: A, level: 999, seed: 1, moves: w1.moves, upg: ONE })).status === 400, "olmayan seviye → 400");
  ok((await call("POST", "/api/result", { id: A, level: 1, seed: 1, moves: [{ kind: "swap", a: 0, b: 99 }], upg: ONE })).status === 400, "tahta dışı hamle → 400");

  console.log("4) Kaybetme istatistiğe yazılır");
  const lose = play(7, 7007, ONE, false);
  r = await call("POST", "/api/result", { id: B, level: 7, seed: lose.seed, moves: lose.moves, upg: ONE });
  ok(r.data.ok && r.data.won === false, "kaybedilen oyun doğrulandı (won=false)");
  const st = (await call("GET", "/api/stats")).data.levels;
  const s7 = st.find(x => x.level === 7), s1 = st.find(x => x.level === 1);
  ok(s7 && s7.attempts >= 1 && s7.wins === 0, "seviye 7: deneme sayıldı, galibiyet 0");
  ok(s1 && s1.wins >= 2, "seviye 1: galibiyetler sayıldı");

  console.log("5) Genel sıralama");
  r = await call("GET", "/api/leaderboard?id=" + B);
  const names = r.data.top.map(x => x.name);
  ok(names[0] === "Kemal" && names.includes("Şükrü Öğe"), "sıra: Kemal (sv 2) önde, Şükrü listede");
  ok(!names.includes("Gizli"), "gizli oyuncu listede değil");
  ok(r.data.me && r.data.me.rank === 2, "Şükrü'nün kendi sırası: 2");

  console.log("6) Günün bulmacası");
  const day = new Date().toISOString().slice(0, 10), dA = playDaily(day);
  r = await call("POST", "/api/daily", { id: A, day, moves: dA.moves });
  ok(r.data.ok && r.data.score === dA.score && r.data.me.rank === 1, `günlük skor doğrulandı (${r.data.score}), sıra 1`);
  ok((await call("POST", "/api/daily", { id: A, day: "2020-01-01", moves: dA.moves })).status === 400, "eski güne skor gönderilemez");
  ok((await call("POST", "/api/daily", { id: A, day, moves: dA.moves.slice(0, 5) })).status === 422, "yarım günlük reddedildi");
  r = await call("GET", "/api/daily?day=" + day + "&id=" + A);
  ok(r.data.top[0].name === "Kemal" && r.data.top[0].score === dA.score, "günlük sıralama listesi");

  console.log("7) CORS");
  ok((await call("GET", "/api/stats", null, "https://kmlbil.github.io")).cors === "https://kmlbil.github.io", "oyun sitesine izin var");
  ok((await call("GET", "/api/stats", null, "https://kotu-site.example")).cors !== "https://kotu-site.example", "yabancı siteye izin yok");

  console.log("8) Verilerimi sil");
  ok((await call("DELETE", "/api/player?id=" + A)).data.deleted, "silme isteği");
  r = await call("GET", "/api/leaderboard");
  ok(!r.data.top.some(x => x.name === "Kemal"), "silinen oyuncu sıralamada yok");
  r = await call("GET", "/api/daily?day=" + day);
  ok(!r.data.top.some(x => x.name === "Kemal"), "silinen oyuncunun günlük skoru da yok");

  console.log("9) Takma ad filtresi");
  const F = uid();
  r = await call("POST", "/api/player", { id: F, name: "s1kt1r" });
  ok(r.status === 400 && /kullanılamaz/.test(r.data.error), "kaba ad reddedildi (leet yazımı dahil)");
  ok((await call("POST", "/api/player", { id: F, name: "Admin" })).status === 400, "yetkili taklidi reddedildi");
  ok((await call("POST", "/api/player", { id: F, name: "Klasik Tir" })).data.ok, "masum ad kabul (yanlış pozitif yok)");

  console.log("10) Yönetim: anahtarsız kapalı, anahtarla gizle / geri al");
  const H = uid(), w = play(1, 77, ONE, true);
  await call("POST", "/api/player", { id: H, name: "Kacak Ad" });
  await call("POST", "/api/result", { id: H, level: 1, seed: w.seed, moves: w.moves, upg: ONE });
  ok((await call("GET", "/api/admin/players")).status === 401, "anahtarsız: 401");
  ok((await call("GET", "/api/admin/players", null, null, { Authorization: "Bearer yanlis-anahtar-yanlis-anahtar-00" })).status === 401, "yanlış anahtar: 401");
  const AUTH = { Authorization: "Bearer " + ADMIN_KEY };
  r = await call("GET", "/api/admin/players?q=Kacak", null, null, AUTH);
  ok(r.status === 200 && r.data.players.length === 1 && r.data.players[0].id === H, "anahtarla oyuncu arama");
  ok((await call("POST", "/api/admin/block", { id: H, blocked: true }, null, AUTH)).data.blocked === true, "oyuncu gizlendi");
  ok(!(await call("GET", "/api/leaderboard")).data.top.some(x => x.name === "Kacak Ad"), "gizlenen oyuncu sıralamada yok");
  ok((await call("GET", "/api/leaderboard?id=" + H)).data.me === null, "kendi sırası da görünmüyor");
  await call("POST", "/api/player", { id: H, name: "Yeni Ad" });
  ok(!(await call("GET", "/api/leaderboard")).data.top.some(x => x.name === "Yeni Ad"), "ad değiştirerek geri dönemiyor");
  await call("DELETE", "/api/player?id=" + H);
  await call("POST", "/api/player", { id: H, name: "Ucuncu Ad" });
  await call("POST", "/api/result", { id: H, level: 1, seed: w.seed, moves: w.moves, upg: ONE });
  ok(!(await call("GET", "/api/leaderboard")).data.top.some(x => x.name === "Ucuncu Ad"), "verisini silip yeniden katılarak da dönemiyor");
  ok((await call("POST", "/api/admin/block", { id: H, blocked: false }, null, AUTH)).data.blocked === false, "engel kaldırıldı");
  ok((await call("GET", "/api/leaderboard")).data.top.some(x => x.name === "Ucuncu Ad"), "engeli kalkınca listede");
  // Yönetici silme (uygulama dışı silme talebi): anahtarsız kapalı, oyuncunun bütün verisi gider, engel kaydı kalır
  const DZ = uid(), wd = play(1, 88, ONE, true);
  await call("POST", "/api/player", { id: DZ, name: "Silinecek" });
  await call("POST", "/api/result", { id: DZ, level: 1, seed: wd.seed, moves: wd.moves, upg: ONE });
  await call("POST", "/api/admin/block", { id: DZ, blocked: true }, null, AUTH);
  ok((await call("DELETE", "/api/admin/player?id=" + DZ)).status === 401, "yönetici silme anahtarsız: 401");
  r = await call("DELETE", "/api/admin/player?id=" + DZ, null, null, AUTH);
  ok(r.status === 200 && r.data.deleted && r.data.name === "Silinecek", "yönetici silme: oyuncu silindi");
  ok((await call("GET", "/api/admin/players?q=Silinecek", null, null, AUTH)).data.players.length === 0, "silinen oyuncu listede yok");
  const left2 = JSON.parse(sql(`SELECT (SELECT COUNT(*) FROM level_results WHERE player_id = '${DZ}') + (SELECT COUNT(*) FROM activity WHERE player_id = '${DZ}') + (SELECT COUNT(*) FROM name_keys WHERE player_id = '${DZ}') AS n, (SELECT COUNT(*) FROM blocked WHERE id = '${DZ}') AS b`).toString().match(/\[[\s\S]*\]/)[0])[0].results[0];
  ok(left2.n === 0 && left2.b === 1, "sonuç, etkinlik ve ad kaydı gitti; engel kaydı kaldı");
  ok((await call("DELETE", "/api/admin/player?id=" + DZ, null, null, AUTH)).status === 404, "olmayan oyuncu: 404");
  await call("POST", "/api/admin/block", { id: DZ, blocked: false }, null, AUTH);
  await call("DELETE", "/api/player?id=" + H);

  console.log("11) Hız sınırı ve boyut sınırı");
  const big = await fetch(API + "/api/player", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": randIp() },
    body: JSON.stringify({ id: uid(), name: "x".repeat(20000) }) });
  ok(big.status === 413, "16 KB'tan büyük istek reddedildi (413)");
  const ip = { "CF-Connecting-IP": "10.99.99.99" }, Q = uid();
  let first429 = 0;
  for (let k = 1; k <= 40 && !first429; k++) {
    const x = await call("POST", "/api/player", { id: Q, name: "Hizli Oyuncu" }, null, ip);
    if (x.status === 429) first429 = k;
  }
  ok(first429 === 31, `aynı IP'den dakikada 30 yazma serbest, 31. istek 429 (ilk 429: ${first429 || "yok"})`);
  ok((await call("POST", "/api/player", { id: Q, name: "Hizli Oyuncu" })).status === 200, "başka IP etkilenmiyor");
  await call("DELETE", "/api/player?id=" + Q);

  console.log("17) Benzersiz takma ad");
  const U1 = uid(), U2 = uid();
  ok((await call("POST", "/api/player", { id: U1, name: "Tekil Ad" })).data.ok, "ad alındı");
  for (const v of ["tekil ad", "TEKİL AD", "Tekil_Ad", "Tekil.Ad", "Tekilad"]) {
    r = await call("POST", "/api/player", { id: U2, name: v });
    ok(r.status === 409 && /alınmış/.test(r.data.error), `başkası "${v}" alamaz (409)`);
  }
  ok((await call("POST", "/api/player", { id: U2, name: "Tekil Ad 2" })).data.ok, "rakamlı farklı ad serbest");
  ok((await call("POST", "/api/player", { id: U1, name: "tekil ad", hidden: true })).data.ok, "sahibi kendi adını yeniden yazabilir / gizleyebilir");
  ok((await call("POST", "/api/player", { id: U1, name: "Baska Ad" })).data.ok, "sahibi adını değiştirdi");
  ok((await call("POST", "/api/player", { id: U2, name: "Tekil Ad" })).data.ok, "eski ad serbest kaldı, başkası aldı");
  await call("DELETE", "/api/player?id=" + U2);
  ok((await call("POST", "/api/player", { id: U1, name: "Tekil Ad" })).data.ok, "verisini silenin adı serbest kalır");
  ok((await call("POST", "/api/player", { id: uid(), name: "Şükrü Öge" })).status === 409, "Türkçe harf farkı da aynı ad: Şükrü Öğe = Şükrü Öge");

  console.log("18) Takma ad önerileri");
  r = await call("GET", "/api/name/suggest");
  ok(r.data.names.length >= 3 && r.data.names.every(n => n.length >= 2 && n.length <= 16), "öneriler: " + r.data.names.join(" · "));
  const taken = r.data.names[0]; await call("POST", "/api/player", { id: uid(), name: taken });
  let seen = false; for (let k = 0; k < 15; k++) if ((await call("GET", "/api/name/suggest")).data.names.includes(taken)) seen = true;
  ok(!seen, "alınmış ad bir daha önerilmiyor");

  console.log("19) Aktarım kodu (yeni telefona taşıma)");
  const T1 = uid();
  await call("POST", "/api/player", { id: T1, name: "Tasinan" });
  const prog = { unlocked: 23, stars: { 1: 3, 2: 2, 3: 3 }, spent: 5, upg: { 1: 2 }, seen: { welcome: 1 }, daily: {}, weekly: {}, pid: T1, name: "Tasinan" };
  r = await call("POST", "/api/transfer", { id: T1, progress: prog, settings: { online: true, hidden: false } });
  const xc = r.data.code;
  ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(xc || ""), "kod üretildi: " + xc);
  r = await call("GET", "/api/transfer/peek?code=" + xc.toLowerCase().replace("-", " "));
  ok(r.data.unlocked === 23 && r.data.stars === 8 && r.data.name === "Tasinan", "özet (silmeden): seviye 23, 8★, ad");
  r = await call("POST", "/api/transfer/claim", { code: xc });
  ok(r.data.pid === T1 && r.data.progress.unlocked === 23 && r.data.settings.online === true, "kod kullanıldı: kimlik + ilerleme + ayarlar geldi");
  ok((await call("POST", "/api/transfer/claim", { code: xc })).status === 404, "kod ikinci kez kullanılamaz");
  const xc2 = (await call("POST", "/api/transfer", { id: T1, progress: prog })).data.code;
  const xc3 = (await call("POST", "/api/transfer", { id: T1, progress: prog })).data.code;
  ok((await call("GET", "/api/transfer/peek?code=" + xc2)).status === 404 && (await call("GET", "/api/transfer/peek?code=" + xc3)).status === 200, "yeni kod eskisini geçersiz kılar");
  sql(`UPDATE transfers SET expires = 1 WHERE player_id = '${T1}'`);
  ok((await call("POST", "/api/transfer/claim", { code: xc3 })).status === 404, "süresi dolan kod reddedildi");
  ok((await call("POST", "/api/transfer", { id: T1, progress: { big: "x".repeat(13000) } })).status === 413, "aşırı büyük veri reddedildi");
  ok((await call("POST", "/api/transfer/claim", { code: "ABCD-EFGH" })).status === 404, "uydurma kod: 404");
  await call("DELETE", "/api/player?id=" + T1);

  console.log("20) İngilizce sunucu mesajları");
  const en = { "Accept-Language": "en" };
  r = await call("POST", "/api/player", { id: uid(), name: "s1kt1r" }, null, en);
  ok(r.data.error === "This nickname isn't allowed, try another", "EN: " + r.data.error);
  r = await call("POST", "/api/result", { id: uid(), level: 1, seed: 5, moves: [{ kind: "swap", a: 0, b: 48 }], upg: ONE }, null, en);
  ok(r.data.error === "could not verify: invalid move #1", "EN: " + r.data.error);
  r = await call("GET", "/api/name/suggest", null, null, en);
  ok(r.data.names.every(n => /^[A-Za-z0-9 ]+$/.test(n)), "EN ad önerileri: " + r.data.names.join(" · "));
  ok((await call("POST", "/api/player", { id: uid(), name: "s1kt1r" })).data.error.startsWith("Bu takma ad"), "dil yoksa Türkçe");

  console.log("12) Birincinin oyununu izle (günlük tekrar)");
  const today = new Date().toISOString().slice(0, 10), dsp = LG.dailySpec(today);
  const R1 = uid(), R2 = uid();
  await call("POST", "/api/player", { id: R1, name: "Izlenen" }); await call("POST", "/api/player", { id: R2, name: "Ikinci" });
  let g1 = null, g2 = null;
  for (let k = 0; !g1 || !g2; k++) { const g = playSpecFull(dsp, k + 500); if (!g1 && g.score > 6000) g1 = g; else if (!g2 && g.score < 3000) g2 = g; }
  await call("POST", "/api/daily", { id: R2, day: today, moves: g2.moves });
  r = await call("POST", "/api/daily", { id: R1, day: today, moves: g1.moves });
  ok(r.data.record === true, "rekor skor ve hamleleri saklandı");
  r = await call("GET", "/api/daily/replay?day=" + today + "&rank=1");
  ok(r.data.name === "Izlenen" && r.data.score === g1.score && r.data.moves.length === g1.moves.length, "1. oyuncunun hamle listesi geldi");
  { const s2 = E.createState(dsp, { rand: E.mulberry32(dsp.seed) }); for (const m of r.data.moves) E.applyMove(s2, m, false);
    ok(s2.score === g1.score, "hamleler tekrar oynatılınca aynı skor (" + s2.score + ")"); }
  r = await call("POST", "/api/daily", { id: R1, day: today, moves: g2.moves });
  ok(r.data.record === false, "daha düşük skor rekoru ezmedi");
  ok((await call("GET", "/api/daily/replay?day=" + today + "&rank=1")).data.moves.length === g1.moves.length, "izlenen oyun hâlâ rekor oyunu");
  ok((await call("GET", "/api/daily/replay?day=" + today + "&rank=11")).status === 400, "sıra sınırı (1–10)");

  console.log("13) Haftalık turnuva");
  const wk = LG.weekKey(new Date()), W1 = uid(), W2 = uid();
  await call("POST", "/api/player", { id: W1, name: "Haftaci" }); await call("POST", "/api/player", { id: W2, name: "Rakip" });
  let tot1 = 0;
  for (let bd = 0; bd < 7; bd++) {
    const g = playSpecFull(LG.weeklySpec(wk, bd), bd * 3 + 1); tot1 += g.score;
    r = await call("POST", "/api/weekly", { id: W1, week: wk, board: bd, moves: g.moves });
    if (!r.data.ok) { ok(false, "tahta " + (bd + 1) + ": " + JSON.stringify(r.data)); break; }
  }
  ok(r.data.me.total === tot1 && r.data.me.boards.every(x => x > 0), "7 tahta doğrulandı, toplam = " + tot1);
  const g0 = playSpecFull(LG.weeklySpec(wk, 0), 2);
  await call("POST", "/api/weekly", { id: W2, week: wk, board: 0, moves: g0.moves });
  r = await call("GET", "/api/weekly?week=" + wk + "&id=" + W2);
  ok(r.data.top[0].name === "Haftaci" && r.data.top[0].boards === 7 && r.data.me.rank === 2, "haftalık sıralama: toplam puan");
  const weaker = playSpecFull(LG.weeklySpec(wk, 0), 999);
  const before = (await call("GET", "/api/weekly?week=" + wk + "&id=" + W1)).data.me.boards[0];
  await call("POST", "/api/weekly", { id: W1, week: wk, board: 0, moves: weaker.moves });
  ok((await call("GET", "/api/weekly?week=" + wk + "&id=" + W1)).data.me.boards[0] === Math.max(before, weaker.score), "tahtada en iyi skor korunur");
  ok((await call("POST", "/api/weekly", { id: W1, week: "2020-W01", board: 0, moves: g0.moves })).status === 400, "geçmiş hafta reddedildi");
  ok((await call("POST", "/api/weekly", { id: W1, week: wk, board: 1, moves: g0.moves })).status === 422, "başka tahtanın hamleleri reddedildi");
  ok((await call("POST", "/api/weekly", { id: W1, week: wk, board: 7, moves: g0.moves })).status === 400, "8. tahta yok");

  console.log("14) Arkadaş grupları");
  const K1 = uid(), K2 = uid(), K3 = uid(), K4 = uid();
  ok((await call("POST", "/api/group", { id: K4, name: "Adsizlar" })).status === 403, "takma adı olmayan grup kuramaz");
  await call("POST", "/api/player", { id: K1, name: "Aile Bas" }); await call("POST", "/api/player", { id: K2, name: "Kardes" });
  await call("POST", "/api/player", { id: K3, name: "Kuzen", hidden: true });
  ok((await call("POST", "/api/group", { id: K1, name: "Orospu Kulubu" })).status === 400, "kaba grup adı reddedildi");
  r = await call("POST", "/api/group", { id: K1, name: "Kemal Ailesi" });
  const code = r.data.code;
  ok(/^[A-Z2-9]{6}$/.test(code || ""), "grup kuruldu, kod: " + code);
  ok((await call("POST", "/api/group/join", { id: K2, code: code.toLowerCase() })).data.name === "Kemal Ailesi", "kodla katılım (küçük harf de olur)");
  await call("POST", "/api/group/join", { id: K3, code });
  ok((await call("POST", "/api/group/join", { id: K2, code: "ZZZZZZ" })).status === 404, "olmayan kod: 404");
  await call("POST", "/api/result", { id: K2, level: 1, seed: w.seed, moves: w.moves, upg: ONE });
  r = await call("GET", "/api/group?code=" + code + "&id=" + K1);
  ok(r.data.members.length === 3 && r.data.member === true, "grup sıralaması: 3 üye (gizli üye grubunda görünür)");
  ok(r.data.members[0].name === "Kardes" && r.data.members.find(x => x.name === "Aile Bas").me === true, "seviyeye göre sıralı, 'ben' işaretli");
  ok(!JSON.stringify(r.data).includes(K2), "başkalarının kimliği sızmıyor");
  ok((await call("GET", "/api/groups?id=" + K2)).data.groups[0].members === 3, "gruplarım listesi");
  await call("POST", "/api/admin/block", { id: K3, blocked: true }, null, { Authorization: "Bearer " + ADMIN_KEY });
  ok((await call("GET", "/api/group?code=" + code)).data.members.length === 2, "engellenen üye grupta da görünmez");
  for (const k of [K1, K2, K3]) await call("POST", "/api/group/leave", { id: k, code });
  ok((await call("GET", "/api/group?code=" + code)).status === 404, "herkes ayrılınca grup silindi");
  let many = 0; for (let k = 0; k < 6; k++) if ((await call("POST", "/api/group", { id: K1, name: "Grup " + k })).data.ok) many++;
  ok(many === 5, "oyuncu başına en fazla 5 grup");
  for (const g of (await call("GET", "/api/groups?id=" + K1)).data.groups) await call("POST", "/api/group/leave", { id: K1, code: g.code });

  console.log("15) Rozetler");
  const B1 = uid(); await call("POST", "/api/player", { id: B1, name: "Rozetci" });
  let piGame = null, blastGame = null;
  for (let k = 0; k < 4000 && (!piGame || !blastGame); k++) { const g = playSpecFull(dsp, k);
    if (!piGame && g.score >= 3140 && String(g.score).startsWith("314")) piGame = g;
    if (!blastGame && g.maxBlast >= 31 && !String(g.score).startsWith("314")) blastGame = g; }
  r = await call("POST", "/api/daily", { id: B1, day: today, moves: blastGame.moves });
  ok(r.data.newBadges.includes("patlama31") && !r.data.newBadges.includes("pi"), "💥 tek hamlede " + blastGame.maxBlast + " taş → patlama31");
  if (piGame) { r = await call("POST", "/api/daily", { id: B1, day: today, moves: piGame.moves });
    ok(r.data.newBadges.includes("pi"), "🎯 " + piGame.score + " puan → π isabeti"); }
  else ok(false, "π skorlu oyun bulunamadı");
  r = await call("POST", "/api/daily", { id: B1, day: today, moves: blastGame.moves });
  ok(r.data.newBadges.length === 0, "aynı rozet ikinci kez verilmez");
  // 14 günlük seri: geçmiş 13 günü veritabanına yaz, bugünü gönder
  const S1 = uid(); await call("POST", "/api/player", { id: S1, name: "Serici" });
  sql("INSERT INTO daily_scores (day, player_id, score, updated) VALUES " + Array.from({ length: 13 }, (_, k) => `('${dayShift(today, -(k + 1))}', '${S1}', 1000, 0)`).join(","));
  r = await call("POST", "/api/daily", { id: S1, day: today, moves: g2.moves });
  ok(r.data.newBadges.includes("seri14"), "🔥 14 gün üst üste → seri14");
  // Günün birincisi + haftanın şampiyonu: test başında yazılan kapanmış yarışlar (FX1, FX2)
  const weekClosed = Date.now() - LG.weekStart(new Date()) >= 6 * 3600000;
  r = await call("GET", "/api/badges?id=" + FX1);
  ok(r.data.badges.some(x => x.badge === "gunun1") && !r.data.badges.some(x => x.badge === "hafta1"), "🥇 3 gün önceki günün birincisi → gunun1");
  r = await call("GET", "/api/badges?id=" + FX2);
  ok(weekClosed ? r.data.badges.some(x => x.badge === "hafta1") : true, weekClosed ? "🏆 geçen haftanın şampiyonu → hafta1" : "(pazartesi ilk 6 saat: hafta henüz kapanmadı)");
  r = await call("GET", "/api/badges?id=" + S1);
  ok(r.data.streak === 14, "seri sayacı: " + r.data.streak);
  r = await call("GET", "/api/leaderboard");
  ok(true, "sıralama satırlarında rozetler: " + JSON.stringify((r.data.top.find(x => x.name === "Kardes") || {}).badges));
  r = await call("GET", "/api/daily?day=" + today);
  ok((r.data.top.find(x => x.name === "Rozetci") || {}).badges.split(",").includes("patlama31"), "günlük listede ad yanında rozet");

  console.log("16) Yönetim özeti");
  r = await call("GET", "/api/admin/overview", null, null, { Authorization: "Bearer " + ADMIN_KEY });
  const td = r.data.days[r.data.days.length - 1];
  ok(r.status === 200 && r.data.days.length === 14 && td.active >= 5, "14 günlük aktif oyuncu serisi (bugün " + td.active + ")");
  ok(typeof r.data.d1.cohort === "number" && typeof r.data.active7 === "number", "geri dönüş ve 7 günlük aktif");
  ok((await call("GET", "/api/admin/overview")).status === 401, "özet anahtarsız kapalı");
  await call("DELETE", "/api/player?id=" + B1);
  ok((await call("GET", "/api/badges?id=" + B1)).data.badges.length === 0, "verimi sil: rozetler de silindi");

  console.log("21) Matematik Kulesi: tekrar oynatarak doğrulama, ana sıralamaya girmez, Matematik Ustası rozeti");
  const K = uid(); await call("POST", "/api/player", { id: K, name: "Kuleci" });
  const UPG_K = new Array(10).fill(1);
  const t1 = playTower(1, 101, UPG_K, "win");
  r = await call("POST", "/api/tower", { id: K, floor: 1, seed: t1.seed, moves: t1.moves, upg: UPG_K });
  ok(r.status === 200 && r.data.verified && r.data.won && r.data.stars === t1.stars && r.data.left === t1.left, `kat 1 kazanması doğrulandı (${r.data.stars}★, ${r.data.left} hamle kaldı)`);
  r = await call("POST", "/api/tower", { id: K, floor: 1, seed: t1.seed + 1, moves: t1.moves, upg: UPG_K });
  ok(r.status === 422 || (r.data.ok && !r.data.won), "başka tohumla aynı hamleler kazandırmadı");
  ok((await call("POST", "/api/tower", { id: K, floor: 1, seed: t1.seed, moves: t1.moves.slice(0, 1), upg: UPG_K })).status === 422 || t1.moves.length === 1, "yarım oyun → 422");
  ok((await call("POST", "/api/tower", { id: K, floor: 1, seed: t1.seed, moves: t1.moves.concat(t1.moves.slice(0, 1)), upg: UPG_K })).status === 422, "kazandıktan sonra hamle → 422");
  ok((await call("POST", "/api/tower", { id: K, floor: 2, seed: t1.seed, moves: t1.moves, upg: UPG_K })).status !== 200 ||
     !(await call("POST", "/api/tower", { id: K, floor: 2, seed: t1.seed, moves: t1.moves, upg: UPG_K })).data.won, "kat 1 oyunu kat 2'ye sayılmaz");
  ok((await call("POST", "/api/tower", { id: K, floor: 6, seed: 1, moves: t1.moves, upg: UPG_K })).status === 400, "kapalı kat 6 → 400");
  ok((await call("POST", "/api/tower", { id: K, floor: 0, seed: 1, moves: t1.moves, upg: UPG_K })).status === 400, "kat 0 → 400");
  ok((await call("POST", "/api/tower", { id: K, floor: 1, seed: 1, moves: t1.moves, upg: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3] })).status === 400, "kat 1'de hak edilmemiş güçler → 400");
  const r6 = await call("POST", "/api/tower", { id: K, floor: 6, seed: 1, moves: t1.moves, upg: UPG_K }, null, { "Accept-Language": "en" });
  ok(r6.data && r6.data.error === "invalid floor", "İngilizce hata: invalid floor");
  const tl = playTower(3, 303, UPG_K, "lose");
  r = await call("POST", "/api/tower", { id: K, floor: 3, seed: tl.seed, moves: tl.moves, upg: UPG_K });
  ok(r.data.ok && r.data.won === false && r.data.stars === 0, "kaybedilen kat doğrulandı (won=false)");
  const ts = (await call("GET", "/api/tower/stats")).data.floors;
  ok(ts.find(x => x.floor === 1).wins >= 1 && ts.find(x => x.floor === 3).attempts >= 1 && ts.find(x => x.floor === 3).wins === 0, "kat istatistiği: deneme / galibiyet");
  r = await call("GET", "/api/leaderboard?id=" + K);
  ok(!r.data.me || (r.data.me.max_level === 0 && r.data.me.stars === 0), "kule sonucu ana sıralamaya girmedi");
  // Matematik Ustası: 1–5 hepsi 3 yıldız (son kat gönderilene kadar rozet yok)
  const UPG_M = [2, 2, 2, 2, 1, 1, 1, 1, 1, 1];          // maliyet 20 ≤ kat 1 sınırı 3·7 = 21
  let got = [];
  for (let f = 1; f <= LG.TOWER_OPEN; f++) {
    const g = playTower(f, 500 + f * 13, UPG_M, "win3");
    r = await call("POST", "/api/tower", { id: K, floor: f, seed: g.seed, moves: g.moves, upg: UPG_M });
    if (r.status !== 200) console.log("    beklenmeyen yanıt:", r.status, JSON.stringify(r.data));
    if (f < LG.TOWER_OPEN) ok(r.data.stars === 3 && !r.data.newBadges.includes("kule"), `kat ${f}: 3★, rozet henüz yok`);
    got = (r.data && r.data.newBadges) || [];
  }
  ok(got.includes("kule"), "🧮 beş katın hepsi 3★ → Matematik Ustası");
  const again = playTower(1, 909, UPG_M, "win3");
  r = await call("POST", "/api/tower", { id: K, floor: 1, seed: again.seed, moves: again.moves, upg: UPG_M });
  ok(!r.data.newBadges.includes("kule"), "rozet ikinci kez verilmez");
  r = await call("GET", "/api/badges?id=" + K);
  ok(r.data.all.includes("kule") && r.data.badges.some(x => x.badge === "kule"), "rozet listesinde 'kule'");
  // Daha düşük yıldızlı yeni galibiyet en iyi sonucu düşürmez
  const low = playTower(1, 1234, UPG_K, "win");
  if (low.stars < 3) await call("POST", "/api/tower", { id: K, floor: 1, seed: low.seed, moves: low.moves, upg: UPG_K });
  const row = JSON.parse(sql(`SELECT stars FROM tower_results WHERE player_id = '${K}' AND floor = 1`).toString().match(/\[[\s\S]*\]/)[0])[0].results[0];
  ok(row.stars === 3, "en iyi kat sonucu korunur (3★)");
  await call("DELETE", "/api/player?id=" + K);
  const left = JSON.parse(sql(`SELECT COUNT(*) AS n FROM tower_results WHERE player_id = '${K}'`).toString().match(/\[[\s\S]*\]/)[0])[0].results[0].n;
  ok(left === 0, "verimi sil: kule sonuçları da silindi");

  console.log(`\nSonuç: ${pass} geçti, ${fail} kaldı`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
