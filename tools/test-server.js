// Sunucu API testi (yerel `wrangler dev` üzerinde): node tools/test-server.js [http://127.0.0.1:8787]
"use strict";
const E = require("../src/engine.js"), LG = require("../src/levelgen.js"), S = require("./sim.js");
const LEVELS = require("./levels.json");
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
function playDaily(day) {
  const spec = LG.dailySpec(day), s = E.createState(spec, { rand: E.mulberry32(spec.seed) }), r2 = E.mulberry32(5), moves = [];
  while (s.moves > 0) { const m = S.chooseMove(s, "greedy", r2); E.applyMove(s, m, false); moves.push(m); }
  return { moves, score: s.score };
}
const ONE = new Array(10).fill(1);

(async () => {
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

  console.log(`\nSonuç: ${pass} geçti, ${fail} kaldı`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
