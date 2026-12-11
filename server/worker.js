// Pi Puzzle Party — çevrimiçi sıralama sunucusu (Cloudflare Worker + D1)
//
// Hile koruması: istemci skor GÖNDERMEZ. Tohum + hamle listesi gönderir; sunucu oyunla AYNI motoru
// (src/engine.js) aynı tohumla baştan oynatır ve skoru, yıldızı, kazanmayı kendisi hesaplar.
//
// Uçlar
//   POST   /api/player           {id, name, hidden}          takma ad / görünürlük
//   DELETE /api/player?id=                                   oyuncunun tüm verisini sil
//   POST   /api/result           {id, level, seed, moves, upg}  seviye denemesi (tekrar oynatılır)
//   POST   /api/daily            {id, day, moves}            günün bulmacası (tohum sunucuda)
//   GET    /api/leaderboard?id=                              genel sıralama (+ benim sıram)
//   GET    /api/daily?day=&id=                               günlük sıralama (+ benim sıram)
//   GET    /api/stats                                        seviye başına deneme/galibiyet
//   GET    /api/daily/replay?day=&rank=                      günlük sıralamada N. oyuncunun oyunu (izlemek için)
//   POST   /api/weekly           {id, week, board, moves}    haftalık turnuva tahtası
//   GET    /api/weekly?week=&id=                             haftalık sıralama (+ benim tahtalarım)
//   POST   /api/group            {id, name}                  grup kur → davet kodu
//   POST   /api/group/join       {id, code}                  gruba katıl
//   POST   /api/group/leave      {id, code}                  gruptan ayrıl
//   GET    /api/groups?id=                                   gruplarım
//   GET    /api/group?code=&id=&day=                         grup sıralaması
//   GET    /api/badges?id=                                   rozetlerim
//   GET    /api/name/suggest                                 boşta olan π temalı takma ad önerileri
//   POST   /api/tower            {id, floor, seed, moves, upg}  Matematik Kulesi katı (tekrar oynatılır; ana sıralamaya girmez)
//   GET    /api/tower/stats                                  kat başına deneme/galibiyet
//   POST   /api/transfer         {id, progress, settings}    aktarım kodu üret (24 saat, tek kullanım)
//   GET    /api/transfer/peek?code=                          koddaki ilerlemenin özeti (silmeden)
//   POST   /api/transfer/claim   {code}                      kodu kullan → kimlik + ilerleme
//   GET    /api/admin/players?q=                             (yönetici) oyuncu ara
//   GET    /api/admin/overview                               (yönetici) aktif oyuncu, geri dönüş, bırakılan seviye
//   POST   /api/admin/block      {id, blocked}               (yönetici) oyuncuyu listeden gizle / geri al
//   DELETE /api/admin/player?id=                             (yönetici) oyuncunun tüm verisini sil (uygulama dışı silme talebi)
//
// Koruma: takma ad filtresi (namefilter.js), IP başına hız sınırı (429), istek boyutu sınırı (413).
// Yönetici anahtarı Cloudflare'de "ADMIN_KEY" gizli değişkeninde durur; kodda/depoda yoktur.
import E from "../src/engine.js";
import LG from "../src/levelgen.js";
import LEVELS from "../tools/levels.json";
import TOWER from "../tools/tower.json";
import SCHEMA from "./schema.sql";
import { nameAllowed, nameKey } from "./namefilter.js";

const ORIGINS = ["https://kmlbil.github.io", "http://localhost:8765", "http://127.0.0.1:8765"];
const UPG_COST = { 2: 5, 3: 10 };
const MAX_MOVES_PER_RUN = 80;
const TOP = 50;
const MAX_BODY = 16 * 1024;                       // en uzun meşru istek ~2 KB
// Hız sınırları (IP başına, dakikada). wrangler.toml'daki ratelimits bağları yoksa bellek içi yedek kullanılır.
const LIMITS = { write: 30, read: 120, admin: 60 };
const NOT_BLOCKED = "NOT IN (SELECT id FROM blocked)";

// ---------- yardımcılar ----------
function corsHeaders(req) {
  const o = req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept-Language",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
const json = (req, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(req) } });
// Hata mesajları: istemci Accept-Language: en gönderirse İngilizce
const langOf = req => /^en\b/i.test(req.headers.get("Accept-Language") || "") ? "en" : "tr";
const EN_MSG = {
  "Bu grup adı kullanılamaz, başka bir ad dene": "This group name isn't allowed, try another",
  "Bu takma ad alınmış, başka bir ad dene": "This nickname is taken, try another",
  "Bu takma ad kullanılamaz, başka bir ad dene": "This nickname isn't allowed, try another",
  "Kod bulunamadı ya da süresi doldu": "Code not found or expired",
  "bu hafta kapandı": "this week has closed", "bulunamadı": "not found", "böyle bir grup yok": "no such group",
  "geçersiz grup kodu": "invalid group code", "geçersiz gün": "invalid day", "geçersiz güç seviyeleri": "invalid power levels",
  "geçersiz hafta": "invalid week", "geçersiz hamle listesi": "invalid move list", "geçersiz istek": "invalid request",
  "geçersiz kimlik": "invalid id", "geçersiz kat": "invalid floor", "geçersiz seviye": "invalid level", "geçersiz tahta": "invalid board", "geçersiz tohum": "invalid seed",
  "grup adı 2–16 karakter olmalı": "group name must be 2–16 characters", "grup dolu (en fazla 50 kişi)": "group is full (max 50 members)",
  "ilerleme verisi yok": "no progress data", "ilerleme verisi çok büyük": "progress data too large", "istek çok büyük": "request too large",
  "kayıt yok": "no recording", "kod üretilemedi, tekrar dene": "couldn't create a code, try again", "oyun bitmemiş": "game not finished",
  "sunucu hatası": "server error", "yetkisiz": "unauthorized", "önce sıralamaya katıl": "join the ranking first",
  "takma ad 2–16 karakter olmalı; harf, rakam, boşluk, _ . - kullanılabilir": "nickname must be 2–16 characters: letters, digits, space, _ . -",
  "Çok sık istek; biraz bekleyip tekrar dene": "Too many requests; wait a moment and try again",
  "doğrulanamadı: ": "could not verify: ", "kazanıldıktan sonra hamle": "move after win", "geçersiz hamle #": "invalid move #",
  "en fazla {n} grupta olabilirsin": "you can be in at most {n} groups"
};
function trMsg(req, msg) {
  if (langOf(req) !== "en") return msg;
  if (EN_MSG[msg]) return EN_MSG[msg];
  let m = msg.match(/^en fazla (\d+) grupta olabilirsin$/); if (m) return EN_MSG["en fazla {n} grupta olabilirsin"].replace("{n}", m[1]);
  if (msg.startsWith("doğrulanamadı: ")) { const r = msg.slice(15); m = r.match(/^geçersiz hamle #(\d+)$/);
    return EN_MSG["doğrulanamadı: "] + (m ? EN_MSG["geçersiz hamle #"] + m[1] : (EN_MSG[r] || r)); }
  return msg;
}
const bad = (req, msg, status = 400) => json(req, { ok: false, error: trMsg(req, msg) }, status);

const validId = id => typeof id === "string" && /^[a-zA-Z0-9-]{16,40}$/.test(id);
function cleanName(name) {
  if (typeof name !== "string") return null;
  const n = name.normalize("NFC").replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 16) return null;
  if (!/^[\p{L}\p{N} _.\-]+$/u.test(n)) return null;
  return n;
}
function upgCost(upg) { let c = 0; for (const L of upg) { if (L >= 2) c += UPG_COST[2]; if (L >= 3) c += UPG_COST[3]; } return c; }
function cleanUpg(upg, level) {
  if (!Array.isArray(upg) || upg.length !== 10) return null;
  const out = upg.map(x => (Number.isInteger(x) && x >= 1 && x <= 3) ? x : null);
  if (out.includes(null)) return null;
  // Seviye L'ye gelene kadar en fazla 3·(L−1) yıldız toplanabilir: yükseltmeler bundan pahalı olamaz
  if (upgCost(out) > 3 * (level - 1)) return null;
  return out;
}
function cleanMoves(moves) {
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_MOVES_PER_RUN) return null;
  const ok = i => Number.isInteger(i) && i >= 0 && i < 49;
  const out = [];
  for (const m of moves) {
    if (m && m.kind === "tap" && ok(m.i)) out.push({ kind: "tap", i: m.i });
    else if (m && m.kind === "swap" && ok(m.a) && ok(m.b)) out.push({ kind: "swap", a: m.a, b: m.b });
    else return null;
  }
  return out;
}

/** Oyunu baştan oynatır. Her hamle geçerli olmalı; kazanıldıktan sonra hamle olmamalı. */
function replay(spec, seed, moves, upgrades, stopOnWin) {
  const s = E.createState(spec, { rand: E.mulberry32(seed >>> 0), upgrades });
  let maxBlast = 0;                                   // tek hamlede patlayan en çok taş (rozet için)
  for (let k = 0; k < moves.length; k++) {
    if (stopOnWin && E.isWon(s)) return { ok: false, reason: "kazanıldıktan sonra hamle" };
    const r = E.applyMove(s, moves[k], false);
    if (!r.valid) return { ok: false, reason: "geçersiz hamle #" + (k + 1) };
    let n = 0;
    for (const f of r.frames) n += (f.removed ? f.removed.length : 0) + (f.stonesBroken ? f.stonesBroken.length : 0);
    if (n > maxBlast) maxBlast = n;
  }
  return { ok: true, s, maxBlast };
}

const todayUTC = () => new Date().toISOString().slice(0, 10);
const dayShift = (day, k) => new Date(Date.parse(day + "T00:00:00Z") + k * 86400000).toISOString().slice(0, 10);
const WEEK_GRACE = 6 * 3600000;                  // pazartesi ilk 6 saat: geçen haftanın kuyruktaki sonuçları kabul
function weekAllowed(week) {
  const now = new Date();
  if (week === LG.weekKey(now)) return true;
  return week === LG.weekKey(new Date(now - 7 * 86400000)) && now - LG.weekStart(now) < WEEK_GRACE;
}
const VISIBLE = (a) => `${a}hidden = 0 AND ${a}name IS NOT NULL AND ${a}id NOT IN (SELECT id FROM blocked)`;
const BADGES_OF = (col) => `(SELECT group_concat(badge) FROM badges WHERE player_id = ${col}) AS badges`;
const activityStmt = (db, id) => db.prepare("INSERT INTO activity (day, player_id) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(todayUTC(), id);
function dayAllowed(day) {                  // saat dilimi farkı için ±1 gün tolerans
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const diff = Math.abs(Date.parse(day + "T00:00:00Z") - Date.parse(todayUTC() + "T00:00:00Z"));
  return diff <= 86400000;
}

const isBlocked = async (db, id) => !!(await db.prepare("SELECT 1 AS x FROM blocked WHERE id = ?").bind(id).first());

async function ensurePlayer(db, id) {
  const now = Date.now();
  await db.prepare("INSERT INTO players (id, name, hidden, created, updated) VALUES (?, NULL, 0, ?, ?) ON CONFLICT(id) DO NOTHING")
    .bind(id, now, now).run();
}
const RANK_SQL = `SELECT COUNT(*) + 1 AS rank FROM players
  WHERE hidden = 0 AND name IS NOT NULL AND id ${NOT_BLOCKED} AND (max_level > ?1 OR (max_level = ?1 AND (stars > ?2 OR (stars = ?2 AND total_score > ?3))))`;
async function myRank(db, id) {
  const me = await db.prepare("SELECT name, hidden, max_level, stars, total_score FROM players WHERE id = ?").bind(id).first();
  if (!me || !me.name || me.hidden || await isBlocked(db, id)) return null;
  const r = await db.prepare(RANK_SQL).bind(me.max_level, me.stars, me.total_score).first();
  return { rank: r.rank, name: me.name, max_level: me.max_level, stars: me.stars, total_score: me.total_score };
}

// ---------- rozetler ----------
// pi: puanı 3-1-4 ile başlar (ör. 3140, 31405) · patlama31: tek hamlede ≥31 taş · seri14: 14 gün üst üste günlük
// kapi: 112. seviye (Yokluk Kapısı) geçildi · gunun1: bir günün birincisi · hafta1: bir haftanın şampiyonu
// kule: Matematik Kulesi'nin açık katlarının hepsi 3 yıldız (Matematik Ustası)
const BADGE_IDS = ["pi", "patlama31", "seri14", "kapi", "gunun1", "hafta1", "kule"];
function gameBadges(score, maxBlast) {
  const out = [];
  if (score >= 3140 && String(score).startsWith("314")) out.push("pi");
  if (maxBlast >= 31) out.push("patlama31");
  return out;
}
async function award(db, id, list) {
  const got = [];
  for (const b of list) {
    const r = await db.prepare("INSERT INTO badges (player_id, badge, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(id, b, Date.now()).run();
    if (r.meta && r.meta.changes) got.push(b);
  }
  return got;
}
async function dailyStreak(db, id, day) {
  const rows = (await db.prepare("SELECT day FROM daily_scores WHERE player_id = ? AND day <= ? ORDER BY day DESC LIMIT 20").bind(id, day).all()).results;
  let n = 0, want = day;
  for (const r of rows) { if (r.day !== want) break; n++; want = dayShift(want, -1); }
  return n;
}
// Biten günlük/haftalık yarışların birincisine rozet (yazma isteklerinde tembel çalışır; her anahtar bir kez)
const finalizedSeen = new Set();
async function finalizeContests(db) {
  const now = new Date(), today = todayUTC(), keys = [];
  for (let k = 2; k <= 8; k++) keys.push("d:" + dayShift(today, -k));          // gün anahtarları ±1 gün kabul edildiği için 2 gün sonra kapanır
  if (now - LG.weekStart(now) >= WEEK_GRACE) keys.push("w:" + LG.weekKey(new Date(now - 7 * 86400000)));
  const todo = keys.filter(k => !finalizedSeen.has(k));
  if (!todo.length) return;
  const done = (await db.prepare(`SELECT key FROM finalized WHERE key IN (${todo.map(() => "?").join(",")})`).bind(...todo).all()).results.map(r => r.key);
  for (const k of done) finalizedSeen.add(k);
  for (const k of todo.filter(k => !done.includes(k))) {
    let top = null;
    if (k.startsWith("d:")) top = await db.prepare(`SELECT d.player_id AS id FROM daily_scores d JOIN players p ON p.id = d.player_id
        WHERE d.day = ? AND ${VISIBLE("p.")} ORDER BY d.score DESC, d.updated ASC LIMIT 1`).bind(k.slice(2)).first();
    else top = await db.prepare(`SELECT w.player_id AS id, SUM(w.score) AS t, MAX(w.updated) AS u FROM weekly_scores w JOIN players p ON p.id = w.player_id
        WHERE w.week = ? AND ${VISIBLE("p.")} GROUP BY w.player_id ORDER BY t DESC, u ASC LIMIT 1`).bind(k.slice(2)).first();
    if (top) await award(db, top.id, [k.startsWith("d:") ? "gunun1" : "hafta1"]);
    await db.prepare("INSERT INTO finalized (key, at) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(k, Date.now()).run();
    finalizedSeen.add(k);
  }
}

// ---------- uçlar ----------
async function postPlayer(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  const name = b.name == null ? null : cleanName(b.name);
  if (b.name != null && !name) return bad(req, "takma ad 2–16 karakter olmalı; harf, rakam, boşluk, _ . - kullanılabilir");
  if (name && !nameAllowed(name)) return bad(req, "Bu takma ad kullanılamaz, başka bir ad dene");
  if (name) {                                     // benzersiz ad: anahtarı al ya da zaten benim olduğunu doğrula
    const key = nameKey(name);
    const owner = await env.DB.prepare("SELECT player_id FROM name_keys WHERE key = ?").bind(key).first();
    if (owner && owner.player_id !== b.id) return bad(req, "Bu takma ad alınmış, başka bir ad dene", 409);
    if (!owner) {
      await env.DB.prepare("DELETE FROM name_keys WHERE player_id = ?").bind(b.id).run();          // eski adımı bırak
      const r = await env.DB.prepare("INSERT INTO name_keys (key, player_id) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(key, b.id).run();
      if (!(r.meta && r.meta.changes)) return bad(req, "Bu takma ad alınmış, başka bir ad dene", 409);   // aynı anda başkası aldı
    }
  }
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO players (id, name, hidden, created, updated) VALUES (?1, ?2, ?3, ?4, ?4)
    ON CONFLICT(id) DO UPDATE SET name = ?2, hidden = ?3, updated = ?4`).bind(b.id, name, b.hidden ? 1 : 0, now).run();
  return json(req, { ok: true, me: await myRank(env.DB, b.id) });
}

/** Oyuncunun sunucudaki tüm verisi (gizlilik politikası "Verilerini silme" ile birebir). Engel kaydı bilerek kalır. */
function deleteAllStmts(db, id) {
  return [
    db.prepare("DELETE FROM players WHERE id = ?").bind(id),
    db.prepare("DELETE FROM level_results WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM tower_results WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM daily_scores WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM daily_replays WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM weekly_scores WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM group_members WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM badges WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM activity WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM name_keys WHERE player_id = ?").bind(id),
    db.prepare("DELETE FROM transfers WHERE player_id = ?").bind(id)
  ];                                      // engel kaydı (blocked) bilerek silinmez
}
async function deletePlayer(req, env, url) {
  const id = url.searchParams.get("id");
  if (!validId(id)) return bad(req, "geçersiz kimlik");
  await env.DB.batch(deleteAllStmts(env.DB, id));
  return json(req, { ok: true, deleted: true });
}

async function postResult(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  const level = b.level;
  if (!Number.isInteger(level) || level < 1 || level > LG.LEVEL_COUNT) return bad(req, "geçersiz seviye");
  if (!Number.isInteger(b.seed) || b.seed < 0 || b.seed > 0xFFFFFFFF) return bad(req, "geçersiz tohum");
  const moves = cleanMoves(b.moves); if (!moves) return bad(req, "geçersiz hamle listesi");
  const upg = cleanUpg(b.upg, level); if (!upg) return bad(req, "geçersiz güç seviyeleri");

  const spec = LG.specFor(level, LEVELS[level - 1]);
  const r = replay(spec, b.seed, moves, upg, true);
  if (!r.ok) return bad(req, "doğrulanamadı: " + r.reason, 422);
  const s = r.s, won = E.isWon(s);
  if (!won && s.moves > 0) return bad(req, "oyun bitmemiş", 422);       // yarım oyun gönderilemez
  const stars = won ? E.starsFor(s) : 0, now = Date.now();

  await ensurePlayer(env.DB, b.id);
  const stmts = [
    activityStmt(env.DB, b.id),
    env.DB.prepare(`INSERT INTO level_stats (level, attempts, wins) VALUES (?1, 1, ?2)
      ON CONFLICT(level) DO UPDATE SET attempts = attempts + 1, wins = wins + ?2`).bind(level, won ? 1 : 0)
  ];
  if (won) {
    stmts.push(env.DB.prepare(`INSERT INTO level_results (player_id, level, best_score, stars, updated) VALUES (?1, ?2, ?3, ?4, ?5)
      ON CONFLICT(player_id, level) DO UPDATE SET best_score = MAX(best_score, ?3), stars = MAX(stars, ?4), updated = ?5`)
      .bind(b.id, level, s.score, stars, now));
    stmts.push(env.DB.prepare(`UPDATE players SET
        max_level = (SELECT COALESCE(MAX(level), 0) FROM level_results WHERE player_id = ?1),
        stars = (SELECT COALESCE(SUM(stars), 0) FROM level_results WHERE player_id = ?1),
        total_score = (SELECT COALESCE(SUM(best_score), 0) FROM level_results WHERE player_id = ?1),
        updated = ?2 WHERE id = ?1`).bind(b.id, now));
  }
  await env.DB.batch(stmts);
  const newBadges = won ? await award(env.DB, b.id, [...gameBadges(s.score, r.maxBlast), ...(level === LG.LEVEL_COUNT ? ["kapi"] : [])]) : [];
  return json(req, { ok: true, verified: true, won, stars, score: s.score, me: await myRank(env.DB, b.id), newBadges });
}

// --- 🧮 Matematik Kulesi
// Oyun sunucuda aynı motor + aynı kat ayarıyla (tools/tower.json) tekrar oynatılır. Açılma koşulu (BOSS 7k, önceki kat)
// istemcide; çevrimdışı kazanılan BOSS'lar sunucuda kayıtlı olmayabileceği için burada şart koşulmaz.
async function postTower(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  const floor = b.floor;
  if (!Number.isInteger(floor) || floor < 1 || floor > LG.TOWER_OPEN) return bad(req, "geçersiz kat");
  if (!Number.isInteger(b.seed) || b.seed < 0 || b.seed > 0xFFFFFFFF) return bad(req, "geçersiz tohum");
  const moves = cleanMoves(b.moves); if (!moves) return bad(req, "geçersiz hamle listesi");
  const upg = cleanUpg(b.upg, LG.towerUnlockLevel(floor) + 1); if (!upg) return bad(req, "geçersiz güç seviyeleri");

  const r = replay(LG.towerSpec(floor, TOWER[floor - 1]), b.seed, moves, upg, true);
  if (!r.ok) return bad(req, "doğrulanamadı: " + r.reason, 422);
  const s = r.s, won = E.isWon(s);
  if (!won && s.moves > 0) return bad(req, "oyun bitmemiş", 422);
  const stars = won ? E.starsFor(s) : 0, now = Date.now();

  await ensurePlayer(env.DB, b.id);
  const stmts = [
    activityStmt(env.DB, b.id),
    env.DB.prepare(`INSERT INTO tower_stats (floor, attempts, wins) VALUES (?1, 1, ?2)
      ON CONFLICT(floor) DO UPDATE SET attempts = attempts + 1, wins = wins + ?2`).bind(floor, won ? 1 : 0)
  ];
  if (won) stmts.push(env.DB.prepare(`INSERT INTO tower_results (player_id, floor, stars, best_left, updated) VALUES (?1, ?2, ?3, ?4, ?5)
      ON CONFLICT(player_id, floor) DO UPDATE SET stars = MAX(stars, ?3), best_left = MAX(best_left, ?4), updated = ?5`)
      .bind(b.id, floor, stars, s.moves, now));
  await env.DB.batch(stmts);
  let newBadges = [];
  if (won) {
    const full = (await env.DB.prepare("SELECT COUNT(*) AS n FROM tower_results WHERE player_id = ? AND floor <= ? AND stars = 3")
      .bind(b.id, LG.TOWER_OPEN).first()).n;
    newBadges = await award(env.DB, b.id, [...gameBadges(s.score, r.maxBlast).filter(x => x === "patlama31"), ...(full >= LG.TOWER_OPEN ? ["kule"] : [])]);
  }
  return json(req, { ok: true, verified: true, won, stars, left: s.moves, floor, newBadges });
}
async function getTowerStats(req, env) {
  const rows = (await env.DB.prepare("SELECT floor, attempts, wins FROM tower_stats ORDER BY floor").all()).results;
  return json(req, { ok: true, floors: rows });
}

async function postDaily(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  if (!dayAllowed(b.day)) return bad(req, "geçersiz gün");
  const moves = cleanMoves(b.moves); if (!moves) return bad(req, "geçersiz hamle listesi");
  const spec = LG.dailySpec(b.day);
  const r = replay(spec, spec.seed, moves, new Array(10).fill(1), false);
  if (!r.ok) return bad(req, "doğrulanamadı: " + r.reason, 422);
  if (r.s.moves > 0) return bad(req, "oyun bitmemiş", 422);
  const score = r.s.score, now = Date.now();
  await ensurePlayer(env.DB, b.id);
  const old = await env.DB.prepare("SELECT score FROM daily_scores WHERE day = ? AND player_id = ?").bind(b.day, b.id).first();
  const stmts = [activityStmt(env.DB, b.id)];
  if (!old || score > old.score) {                 // yalnızca rekor: skor + izlenebilir hamle listesi
    stmts.push(env.DB.prepare(`INSERT INTO daily_scores (day, player_id, score, updated) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT(day, player_id) DO UPDATE SET score = ?3, updated = ?4`).bind(b.day, b.id, score, now));
    stmts.push(env.DB.prepare(`INSERT INTO daily_replays (day, player_id, moves) VALUES (?1, ?2, ?3)
      ON CONFLICT(day, player_id) DO UPDATE SET moves = ?3`).bind(b.day, b.id, JSON.stringify(moves)));
  }
  await env.DB.batch(stmts);
  const cand = gameBadges(score, r.maxBlast);
  if (await dailyStreak(env.DB, b.id, b.day) >= 14) cand.push("seri14");
  const newBadges = await award(env.DB, b.id, cand);
  return json(req, { ok: true, verified: true, score, record: !old || score > old.score, me: await myDailyRank(env.DB, b.day, b.id), newBadges });
}

async function myDailyRank(db, day, id) {
  const me = await db.prepare(`SELECT d.score, p.name, p.hidden FROM daily_scores d JOIN players p ON p.id = d.player_id
    WHERE d.day = ? AND d.player_id = ?`).bind(day, id).first();
  if (!me || !me.name || me.hidden || await isBlocked(db, id)) return null;
  const r = await db.prepare(`SELECT COUNT(*) + 1 AS rank FROM daily_scores d JOIN players p ON p.id = d.player_id
    WHERE d.day = ? AND p.hidden = 0 AND p.name IS NOT NULL AND p.id ${NOT_BLOCKED} AND d.score > ?`).bind(day, me.score).first();
  return { rank: r.rank, name: me.name, score: me.score };
}

async function getLeaderboard(req, env, url) {
  const rows = await env.DB.prepare(`SELECT name, max_level, stars, total_score, ${BADGES_OF("players.id")} FROM players
    WHERE hidden = 0 AND name IS NOT NULL AND max_level > 0 AND id ${NOT_BLOCKED}
    ORDER BY max_level DESC, stars DESC, total_score DESC LIMIT ?`).bind(TOP).all();
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM players WHERE hidden = 0 AND name IS NOT NULL AND max_level > 0 AND id ${NOT_BLOCKED}`).first();
  const id = url.searchParams.get("id");
  return json(req, { ok: true, top: rows.results, players: total.n, me: validId(id) ? await myRank(env.DB, id) : null });
}

async function getDaily(req, env, url) {
  const day = url.searchParams.get("day") || todayUTC();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return bad(req, "geçersiz gün");
  const rows = await env.DB.prepare(`SELECT p.name, d.score, ${BADGES_OF("p.id")} FROM daily_scores d JOIN players p ON p.id = d.player_id
    WHERE d.day = ? AND p.hidden = 0 AND p.name IS NOT NULL AND p.id ${NOT_BLOCKED} ORDER BY d.score DESC LIMIT ?`).bind(day, TOP).all();
  const id = url.searchParams.get("id");
  return json(req, { ok: true, day, top: rows.results, me: validId(id) ? await myDailyRank(env.DB, day, id) : null });
}

async function getDailyReplay(req, env, url) {
  const day = url.searchParams.get("day") || todayUTC(), rank = +(url.searchParams.get("rank") || 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(rank) || rank < 1 || rank > 10) return bad(req, "geçersiz istek");
  const row = await env.DB.prepare(`SELECT p.name, d.score, r.moves FROM daily_scores d JOIN players p ON p.id = d.player_id
    JOIN daily_replays r ON r.day = d.day AND r.player_id = d.player_id
    WHERE d.day = ? AND ${VISIBLE("p.")} ORDER BY d.score DESC, d.updated ASC LIMIT 1 OFFSET ?`).bind(day, rank - 1).first();
  if (!row) return bad(req, "kayıt yok", 404);
  return json(req, { ok: true, day, rank, name: row.name, score: row.score, moves: JSON.parse(row.moves) });
}

// --- haftalık turnuva
async function postWeekly(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  if (typeof b.week !== "string" || !weekAllowed(b.week)) return bad(req, "bu hafta kapandı");
  if (!Number.isInteger(b.board) || b.board < 0 || b.board >= LG.WEEKLY_BOARDS) return bad(req, "geçersiz tahta");
  const moves = cleanMoves(b.moves); if (!moves) return bad(req, "geçersiz hamle listesi");
  const spec = LG.weeklySpec(b.week, b.board);
  const r = replay(spec, spec.seed, moves, new Array(10).fill(1), false);
  if (!r.ok) return bad(req, "doğrulanamadı: " + r.reason, 422);
  if (r.s.moves > 0) return bad(req, "oyun bitmemiş", 422);
  const score = r.s.score, now = Date.now();
  await ensurePlayer(env.DB, b.id);
  await env.DB.batch([
    activityStmt(env.DB, b.id),
    env.DB.prepare(`INSERT INTO weekly_scores (week, player_id, board, score, moves, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      ON CONFLICT(week, player_id, board) DO UPDATE SET score = ?4, moves = ?5, updated = ?6 WHERE ?4 > weekly_scores.score`)
      .bind(b.week, b.id, b.board, score, JSON.stringify(moves), now)
  ]);
  const newBadges = await award(env.DB, b.id, gameBadges(score, r.maxBlast));
  return json(req, { ok: true, verified: true, score, me: await myWeekly(env.DB, b.week, b.id), newBadges });
}
async function myWeekly(db, week, id) {
  const rows = (await db.prepare("SELECT board, score FROM weekly_scores WHERE week = ? AND player_id = ?").bind(week, id).all()).results;
  if (!rows.length) return null;
  const boards = new Array(LG.WEEKLY_BOARDS).fill(0); let total = 0;
  for (const r of rows) { boards[r.board] = r.score; total += r.score; }
  const p = await db.prepare("SELECT name, hidden FROM players WHERE id = ?").bind(id).first();
  let rank = null;
  if (p && p.name && !p.hidden && !(await isBlocked(db, id))) {
    const r = await db.prepare(`SELECT COUNT(*) + 1 AS rank FROM (SELECT SUM(w.score) AS t FROM weekly_scores w JOIN players p ON p.id = w.player_id
      WHERE w.week = ? AND ${VISIBLE("p.")} GROUP BY w.player_id HAVING t > ?)`).bind(week, total).first();
    rank = r.rank;
  }
  return { rank, name: p && p.name, total, boards };
}
async function getWeekly(req, env, url) {
  const week = url.searchParams.get("week") || LG.weekKey(new Date());
  if (!/^\d{4}-W\d{2}$/.test(week)) return bad(req, "geçersiz hafta");
  const rows = await env.DB.prepare(`SELECT p.name, SUM(w.score) AS total, COUNT(*) AS boards, ${BADGES_OF("p.id")}
    FROM weekly_scores w JOIN players p ON p.id = w.player_id
    WHERE w.week = ? AND ${VISIBLE("p.")} GROUP BY w.player_id ORDER BY total DESC, MAX(w.updated) ASC LIMIT ?`).bind(week, TOP).all();
  const id = url.searchParams.get("id");
  return json(req, { ok: true, week, top: rows.results, resetAt: LG.weekStart(new Date()) + 7 * 86400000,
    me: validId(id) ? await myWeekly(env.DB, week, id) : null });
}

// --- arkadaş grupları
const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";       // karışan harfler (I, L, O, 0, 1) yok
const MAX_GROUPS_PER_PLAYER = 5, MAX_MEMBERS = 50;
const validCode = c => typeof c === "string" && new RegExp(`^[${CODE_ABC}]{6}$`).test(c);
function newCode() { const a = crypto.getRandomValues(new Uint8Array(6)); return [...a].map(x => CODE_ABC[x % CODE_ABC.length]).join(""); }
async function requireNamed(db, id) {
  const p = await db.prepare("SELECT name FROM players WHERE id = ?").bind(id).first();
  return !!(p && p.name);
}
async function groupCount(db, id) { return (await db.prepare("SELECT COUNT(*) AS n FROM group_members WHERE player_id = ?").bind(id).first()).n; }
async function postGroup(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  const name = cleanName(b.name);
  if (!name) return bad(req, "grup adı 2–16 karakter olmalı");
  if (!nameAllowed(name)) return bad(req, "Bu grup adı kullanılamaz, başka bir ad dene");
  if (!(await requireNamed(env.DB, b.id))) return bad(req, "önce sıralamaya katıl", 403);
  if (await groupCount(env.DB, b.id) >= MAX_GROUPS_PER_PLAYER) return bad(req, `en fazla ${MAX_GROUPS_PER_PLAYER} grupta olabilirsin`);
  let code = null;
  for (let k = 0; k < 5 && !code; k++) {
    const c = newCode();
    const r = await env.DB.prepare("INSERT INTO groups (code, name, owner, created) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(c, name, b.id, Date.now()).run();
    if (r.meta && r.meta.changes) code = c;
  }
  if (!code) return bad(req, "kod üretilemedi, tekrar dene", 500);
  await env.DB.prepare("INSERT INTO group_members (code, player_id, joined) VALUES (?, ?, ?)").bind(code, b.id, Date.now()).run();
  return json(req, { ok: true, code, name });
}
async function joinGroup(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  const code = String(b.code || "").toUpperCase().trim();
  if (!validCode(code)) return bad(req, "geçersiz grup kodu");
  const g = await env.DB.prepare("SELECT name FROM groups WHERE code = ?").bind(code).first();
  if (!g) return bad(req, "böyle bir grup yok", 404);
  if (!(await requireNamed(env.DB, b.id))) return bad(req, "önce sıralamaya katıl", 403);
  const already = await env.DB.prepare("SELECT 1 AS x FROM group_members WHERE code = ? AND player_id = ?").bind(code, b.id).first();
  if (!already) {
    if (await groupCount(env.DB, b.id) >= MAX_GROUPS_PER_PLAYER) return bad(req, `en fazla ${MAX_GROUPS_PER_PLAYER} grupta olabilirsin`);
    const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM group_members WHERE code = ?").bind(code).first()).n;
    if (n >= MAX_MEMBERS) return bad(req, "grup dolu (en fazla 50 kişi)");
    await env.DB.prepare("INSERT INTO group_members (code, player_id, joined) VALUES (?, ?, ?)").bind(code, b.id, Date.now()).run();
  }
  return json(req, { ok: true, code, name: g.name, already: !!already });
}
async function leaveGroup(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id) || !validCode(b.code)) return bad(req, "geçersiz istek");
  await env.DB.prepare("DELETE FROM group_members WHERE code = ? AND player_id = ?").bind(b.code, b.id).run();
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM group_members WHERE code = ?").bind(b.code).first()).n;
  if (!n) await env.DB.prepare("DELETE FROM groups WHERE code = ?").bind(b.code).run();      // boş grup kalmasın
  return json(req, { ok: true });
}
async function myGroups(req, env, url) {
  const id = url.searchParams.get("id");
  if (!validId(id)) return bad(req, "geçersiz kimlik");
  const rows = await env.DB.prepare(`SELECT g.code, g.name, (SELECT COUNT(*) FROM group_members m2 WHERE m2.code = g.code) AS members
    FROM group_members m JOIN groups g ON g.code = m.code WHERE m.player_id = ? ORDER BY m.joined`).bind(id).all();
  return json(req, { ok: true, groups: rows.results });
}
async function getGroup(req, env, url) {
  const code = String(url.searchParams.get("code") || "").toUpperCase(), id = url.searchParams.get("id");
  if (!validCode(code)) return bad(req, "geçersiz grup kodu");
  const g = await env.DB.prepare("SELECT name FROM groups WHERE code = ?").bind(code).first();
  if (!g) return bad(req, "böyle bir grup yok", 404);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("day") || "") ? url.searchParams.get("day") : todayUTC();
  const week = LG.weekKey(new Date());
  // Grupta "listede görünme" tercihi aranmaz: oyuncu gruba kendisi katıldı. Yönetici engeli geçerli.
  const rows = await env.DB.prepare(`SELECT p.id, p.name, p.max_level, p.stars, p.total_score, ${BADGES_OF("p.id")},
      (SELECT score FROM daily_scores d WHERE d.day = ?2 AND d.player_id = p.id) AS daily,
      (SELECT SUM(score) FROM weekly_scores w WHERE w.week = ?3 AND w.player_id = p.id) AS weekly
    FROM group_members m JOIN players p ON p.id = m.player_id
    WHERE m.code = ?1 AND p.name IS NOT NULL AND p.id NOT IN (SELECT id FROM blocked)
    ORDER BY p.max_level DESC, p.stars DESC, p.total_score DESC`).bind(code, day, week).all();
  const member = validId(id) && rows.results.some(r => r.id === id);
  return json(req, { ok: true, code, name: g.name, day, week, member,
    members: rows.results.map(r => ({ name: r.name, me: r.id === id, max_level: r.max_level, stars: r.stars, total_score: r.total_score,
      daily: r.daily, weekly: r.weekly, badges: r.badges })) });
}

async function getBadges(req, env, url) {
  const id = url.searchParams.get("id");
  if (!validId(id)) return bad(req, "geçersiz kimlik");
  const rows = await env.DB.prepare("SELECT badge, at FROM badges WHERE player_id = ? ORDER BY at").bind(id).all();
  const streak = await dailyStreak(env.DB, id, todayUTC()) || await dailyStreak(env.DB, id, dayShift(todayUTC(), -1));
  return json(req, { ok: true, badges: rows.results, all: BADGE_IDS, streak });
}

// --- takma ad önerileri (π / matematik temalı; yalnızca boşta ve filtreden geçenler)
const SUG_ADJ = ["Hızlı", "Kurnaz", "Sonsuz", "Altın", "Gizli", "Parlak", "Cesur", "Zeki", "Neşeli", "Çılgın", "Sakin", "Usta",
  "Minik", "Dev", "Bilge", "Asal", "Kuantum", "Turbo", "Yıldız", "Uçan", "Gece", "Şimşek", "Mor", "Kızıl"];
const SUG_NOUN = ["Pi", "Sinüs", "Kosinüs", "Kesir", "Vektör", "Oran", "Sigma", "Delta", "Omega", "Euler", "Kare", "Küp",
  "Çember", "Sıfır", "Kök", "Teğet", "İntegral", "Türev", "Matris", "Tanjant", "Fibonacci", "Asal", "Sayı", "Fraktal"];
const SUG_ADJ_EN = ["Swift", "Clever", "Infinite", "Golden", "Secret", "Shiny", "Brave", "Smart", "Happy", "Crazy", "Calm", "Master",
  "Tiny", "Giant", "Wise", "Prime", "Quantum", "Turbo", "Star", "Flying", "Night", "Lightning", "Purple", "Crimson"];
const SUG_NOUN_EN = ["Pi", "Sine", "Cosine", "Fraction", "Vector", "Ratio", "Sigma", "Delta", "Omega", "Euler", "Square", "Cube",
  "Circle", "Zero", "Root", "Tangent", "Integral", "Matrix", "Fibonacci", "Prime", "Number", "Fractal", "Radius", "Axis"];
async function suggestNames(req, env) {
  const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const en = langOf(req) === "en", ADJ = en ? SUG_ADJ_EN : SUG_ADJ, NOUN = en ? SUG_NOUN_EN : SUG_NOUN;
  const cand = new Set();
  for (let k = 0; k < 40 && cand.size < 12; k++) {
    const a = ADJ[rnd(ADJ.length)], n = NOUN[rnd(NOUN.length)];
    if (a === n) continue;
    let name = a + " " + n;
    if (k >= 8 || rnd(3) === 0) name += " " + (rnd(2) ? String(rnd(90) + 10) : ["3", "14", "31", "314"][rnd(4)]);
    if (name.length <= 16 && cleanName(name) && nameAllowed(name)) cand.add(name);
  }
  const list = [...cand], keys = list.map(nameKey);
  const taken = new Set((await env.DB.prepare(`SELECT key FROM name_keys WHERE key IN (${keys.map(() => "?").join(",")})`).bind(...keys).all()).results.map(r => r.key));
  return json(req, { ok: true, names: list.filter((_, i) => !taken.has(keys[i])).slice(0, 4) });
}

// --- cihazlar arası aktarım
const XFER_TTL = 24 * 3600000, XFER_MAX = 12000;
const cleanXfer = c => String(c || "").toUpperCase().replace(/[\s-]/g, "");
async function postTransfer(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  if (!b.progress || typeof b.progress !== "object" || Array.isArray(b.progress)) return bad(req, "ilerleme verisi yok");
  const data = JSON.stringify({ progress: b.progress, settings: b.settings && typeof b.settings === "object" ? b.settings : {} });
  if (data.length > XFER_MAX) return bad(req, "ilerleme verisi çok büyük", 413);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM transfers WHERE player_id = ? OR expires < ?").bind(b.id, now),
  ]);
  for (let k = 0; k < 5; k++) {
    const a = crypto.getRandomValues(new Uint8Array(8)), code = [...a].map(x => CODE_ABC[x % CODE_ABC.length]).join("");
    const r = await env.DB.prepare("INSERT INTO transfers (code, player_id, data, expires) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(code, b.id, data, now + XFER_TTL).run();
    if (r.meta && r.meta.changes) return json(req, { ok: true, code: code.slice(0, 4) + "-" + code.slice(4), expires: now + XFER_TTL });
  }
  return bad(req, "kod üretilemedi, tekrar dene", 500);
}
async function findTransfer(env, raw) {
  const code = cleanXfer(raw);
  if (!new RegExp(`^[${CODE_ABC}]{8}$`).test(code)) return null;
  return await env.DB.prepare("SELECT code, player_id, data FROM transfers WHERE code = ? AND expires > ?").bind(code, Date.now()).first();
}
async function peekTransfer(req, env, url) {
  const t = await findTransfer(env, url.searchParams.get("code"));
  if (!t) return bad(req, "Kod bulunamadı ya da süresi doldu", 404);
  const d = JSON.parse(t.data), p = d.progress || {};
  const stars = Object.values(p.stars || {}).reduce((a, x) => a + (+x || 0), 0);
  return json(req, { ok: true, unlocked: +p.unlocked || 1, stars, name: typeof p.name === "string" ? p.name : null });
}
async function claimTransfer(req, env) {
  const b = await req.json().catch(() => null);
  const t = b && await findTransfer(env, b.code);
  if (!t) return bad(req, "Kod bulunamadı ya da süresi doldu", 404);
  const r = await env.DB.prepare("DELETE FROM transfers WHERE code = ?").bind(t.code).run();     // tek kullanım (yarışta ilk gelen alır)
  if (!(r.meta && r.meta.changes)) return bad(req, "Kod bulunamadı ya da süresi doldu", 404);
  const d = JSON.parse(t.data);
  return json(req, { ok: true, pid: t.player_id, progress: d.progress, settings: d.settings });
}

async function getStats(req, env) {
  const rows = await env.DB.prepare("SELECT level, attempts, wins FROM level_stats ORDER BY level").all();
  return json(req, { ok: true, levels: rows.results });
}

// ---------- yönetim ----------
function adminOk(req, env) {
  const key = env.ADMIN_KEY;
  if (typeof key !== "string" || key.length < 24) return false;          // anahtar tanımlı değilse yönetim kapalı
  const h = req.headers.get("Authorization") || "";
  const got = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (got.length !== key.length) return false;
  let diff = 0; for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);   // sabit süreli
  return diff === 0;
}
async function adminPlayers(req, env, url) {
  const q = (url.searchParams.get("q") || "").trim().slice(0, 32);
  const rows = await env.DB.prepare(`SELECT p.id, p.name, p.hidden, p.max_level, p.stars, p.total_score, p.updated,
      CASE WHEN b.id IS NULL THEN 0 ELSE 1 END AS blocked
    FROM players p LEFT JOIN blocked b ON b.id = p.id
    WHERE p.name IS NOT NULL AND (?1 = '' OR p.name LIKE '%' || ?1 || '%')
    ORDER BY blocked DESC, p.updated DESC LIMIT 100`).bind(q).all();
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM players WHERE name IS NOT NULL").first();
  return json(req, { ok: true, players: rows.results, total: n.n });
}
async function adminOverview(req, env) {
  const db = env.DB, today = todayUTC(), from = dayShift(today, -13);
  const firsts = "(SELECT player_id, MIN(day) AS f FROM activity GROUP BY player_id)";
  const [dau, ret, ret1, ret7, drop, act7, joined] = await db.batch([
    db.prepare("SELECT day, COUNT(*) AS n FROM activity WHERE day >= ? GROUP BY day ORDER BY day").bind(from),
    db.prepare(`SELECT a.day, COUNT(*) AS n FROM activity a JOIN ${firsts} x ON x.player_id = a.player_id
      WHERE a.day >= ? AND x.f < a.day GROUP BY a.day`).bind(from),
    db.prepare(`SELECT COUNT(*) AS cohort, COALESCE(SUM(EXISTS (SELECT 1 FROM activity b WHERE b.player_id = x.player_id AND b.day = date(x.f, '+1 day'))), 0) AS back
      FROM ${firsts} x WHERE x.f <= date(?, '-1 day')`).bind(today),
    db.prepare(`SELECT COUNT(*) AS cohort, COALESCE(SUM(EXISTS (SELECT 1 FROM activity b WHERE b.player_id = x.player_id AND b.day > x.f AND b.day <= date(x.f, '+7 day'))), 0) AS back
      FROM ${firsts} x WHERE x.f <= date(?, '-7 day')`).bind(today),
    db.prepare(`SELECT p.max_level AS level, COUNT(*) AS n FROM players p JOIN (SELECT player_id, MAX(day) AS l FROM activity GROUP BY player_id) y
      ON y.player_id = p.id WHERE y.l < date(?, '-3 day') GROUP BY p.max_level ORDER BY p.max_level`).bind(today),
    db.prepare("SELECT COUNT(DISTINCT player_id) AS n FROM activity WHERE day >= date(?, '-6 day')").bind(today),
    db.prepare("SELECT COUNT(*) AS n FROM players WHERE name IS NOT NULL")
  ]);
  const days = [];
  for (let k = 13; k >= 0; k--) {
    const d = dayShift(today, -k);
    days.push({ day: d, active: (dau.results.find(x => x.day === d) || { n: 0 }).n, returning: (ret.results.find(x => x.day === d) || { n: 0 }).n });
  }
  return json(req, { ok: true, today, days, d1: ret1.results[0], d7: ret7.results[0], dropoff: drop.results,
    active7: act7.results[0].n, joined: joined.results[0].n });
}
async function adminDelete(req, env, url) {
  const id = url.searchParams.get("id");
  if (!validId(id)) return bad(req, "geçersiz kimlik");
  const p = await env.DB.prepare("SELECT name FROM players WHERE id = ?").bind(id).first();
  if (!p) return bad(req, "bulunamadı", 404);
  await env.DB.batch(deleteAllStmts(env.DB, id));
  return json(req, { ok: true, deleted: true, id, name: p.name });
}
async function adminBlock(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  if (b.blocked) await env.DB.prepare("INSERT INTO blocked (id, at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING").bind(b.id, Date.now()).run();
  else await env.DB.prepare("DELETE FROM blocked WHERE id = ?").bind(b.id).run();
  return json(req, { ok: true, id: b.id, blocked: !!b.blocked });
}

// ---------- hız sınırı ----------
const memBuckets = new Map();                     // yedek: bağ yoksa (bu Worker örneği içinde) sabit pencere
function memLimit(key, limit) {
  const now = Date.now(), win = Math.floor(now / 60000);
  let b = memBuckets.get(key);
  if (!b || b.win !== win) { b = { win, n: 0 }; memBuckets.set(key, b); }
  if (memBuckets.size > 5000) for (const [k, v] of memBuckets) if (v.win !== win) memBuckets.delete(k);
  return ++b.n <= limit;
}
async function allowed(env, kind, req) {
  const ip = req.headers.get("CF-Connecting-IP") || "yerel";
  const key = kind + ":" + ip;
  const binding = { write: env.RL_WRITE, read: env.RL_READ, admin: env.RL_ADMIN }[kind];
  if (binding && typeof binding.limit === "function") {
    try { return (await binding.limit({ key })).success; } catch (e) { /* yedeğe düş */ }
  }
  return memLimit(key, LIMITS[kind]);
}

// Benzersiz ad kuralından önce katılmış oyuncuların adlarını ayır (en eski kayıt önce; çakışan sonraki ad değiştirince seçer)
async function backfillNameKeys(db) {
  const rows = (await db.prepare(`SELECT id, name FROM players WHERE name IS NOT NULL
    AND id NOT IN (SELECT player_id FROM name_keys) ORDER BY created LIMIT 500`).all()).results;
  for (const r of rows) await db.prepare("INSERT INTO name_keys (key, player_id) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(nameKey(r.name), r.id).run();
}

// Tablolar yoksa kur (her yeni Worker örneğinde bir kez; CREATE ... IF NOT EXISTS zararsız)
let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    const stmts = SCHEMA.split("\n").filter(l => !l.trim().startsWith("--")).join("\n")
      .split(";").map(x => x.trim()).filter(Boolean);
    schemaReady = db.batch(stmts.map(sql => db.prepare(sql)))
      .then(() => backfillNameKeys(db))
      .catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    if (m === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
    const len = +(req.headers.get("Content-Length") || 0);
    if (len > MAX_BODY) return bad(req, "istek çok büyük", 413);
    const kind = p.startsWith("/api/admin/") ? "admin" : (m === "GET" ? "read" : "write");
    if (!(await allowed(env, kind, req))) return bad(req, "Çok sık istek; biraz bekleyip tekrar dene", 429);
    try {
      await ensureSchema(env.DB);
      if (p === "/api/player" && m === "POST") return await postPlayer(req, env);
      if (p === "/api/player" && m === "DELETE") return await deletePlayer(req, env, url);
      if (p === "/api/result" && m === "POST") return await postResult(req, env);
      if (p === "/api/daily" && m === "POST") return await postDaily(req, env);
      if (p === "/api/daily" && m === "GET") return await getDaily(req, env, url);
      if (p === "/api/leaderboard" && m === "GET") return await getLeaderboard(req, env, url);
      if (p === "/api/stats" && m === "GET") return await getStats(req, env);
      if (p === "/api/tower/stats" && m === "GET") return await getTowerStats(req, env);
      if (m === "POST" && !p.startsWith("/api/admin/")) await finalizeContests(env.DB).catch(() => {});
      if (p === "/api/daily/replay" && m === "GET") return await getDailyReplay(req, env, url);
      if (p === "/api/weekly" && m === "POST") return await postWeekly(req, env);
      if (p === "/api/tower" && m === "POST") return await postTower(req, env);
      if (p === "/api/weekly" && m === "GET") return await getWeekly(req, env, url);
      if (p === "/api/group" && m === "POST") return await postGroup(req, env);
      if (p === "/api/group/join" && m === "POST") return await joinGroup(req, env);
      if (p === "/api/group/leave" && m === "POST") return await leaveGroup(req, env);
      if (p === "/api/groups" && m === "GET") return await myGroups(req, env, url);
      if (p === "/api/group" && m === "GET") return await getGroup(req, env, url);
      if (p === "/api/badges" && m === "GET") return await getBadges(req, env, url);
      if (p === "/api/name/suggest" && m === "GET") return await suggestNames(req, env);
      if (p === "/api/transfer" && m === "POST") return await postTransfer(req, env);
      if (p === "/api/transfer/peek" && m === "GET") return await peekTransfer(req, env, url);
      if (p === "/api/transfer/claim" && m === "POST") return await claimTransfer(req, env);
      if (p.startsWith("/api/admin/")) {
        if (!adminOk(req, env)) return bad(req, "yetkisiz", 401);
        if (p === "/api/admin/players" && m === "GET") return await adminPlayers(req, env, url);
        if (p === "/api/admin/block" && m === "POST") return await adminBlock(req, env);
        if (p === "/api/admin/player" && m === "DELETE") return await adminDelete(req, env, url);
        if (p === "/api/admin/overview" && m === "GET") return await adminOverview(req, env);
      }
      if (p === "/" || p === "/api") return json(req, { ok: true, service: "pi-puzzle-api" });
      return bad(req, "bulunamadı", 404);
    } catch (e) {
      return bad(req, "sunucu hatası", 500);
    }
  }
};
