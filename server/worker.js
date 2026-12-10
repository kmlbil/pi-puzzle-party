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
import E from "../src/engine.js";
import LG from "../src/levelgen.js";
import LEVELS from "../tools/levels.json";
import SCHEMA from "./schema.sql";

const ORIGINS = ["https://kmlbil.github.io", "http://localhost:8765", "http://127.0.0.1:8765"];
const UPG_COST = { 2: 5, 3: 10 };
const MAX_MOVES_PER_RUN = 80;
const TOP = 50;

// ---------- yardımcılar ----------
function corsHeaders(req) {
  const o = req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
const json = (req, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(req) } });
const bad = (req, msg, status = 400) => json(req, { ok: false, error: msg }, status);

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
  for (let k = 0; k < moves.length; k++) {
    if (stopOnWin && E.isWon(s)) return { ok: false, reason: "kazanıldıktan sonra hamle" };
    const r = E.applyMove(s, moves[k], false);
    if (!r.valid) return { ok: false, reason: "geçersiz hamle #" + (k + 1) };
  }
  return { ok: true, s };
}

const todayUTC = () => new Date().toISOString().slice(0, 10);
function dayAllowed(day) {                  // saat dilimi farkı için ±1 gün tolerans
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const diff = Math.abs(Date.parse(day + "T00:00:00Z") - Date.parse(todayUTC() + "T00:00:00Z"));
  return diff <= 86400000;
}

async function ensurePlayer(db, id) {
  const now = Date.now();
  await db.prepare("INSERT INTO players (id, name, hidden, created, updated) VALUES (?, NULL, 0, ?, ?) ON CONFLICT(id) DO NOTHING")
    .bind(id, now, now).run();
}
const RANK_SQL = `SELECT COUNT(*) + 1 AS rank FROM players
  WHERE hidden = 0 AND name IS NOT NULL AND (max_level > ?1 OR (max_level = ?1 AND (stars > ?2 OR (stars = ?2 AND total_score > ?3))))`;
async function myRank(db, id) {
  const me = await db.prepare("SELECT name, hidden, max_level, stars, total_score FROM players WHERE id = ?").bind(id).first();
  if (!me || !me.name || me.hidden) return null;
  const r = await db.prepare(RANK_SQL).bind(me.max_level, me.stars, me.total_score).first();
  return { rank: r.rank, name: me.name, max_level: me.max_level, stars: me.stars, total_score: me.total_score };
}

// ---------- uçlar ----------
async function postPlayer(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !validId(b.id)) return bad(req, "geçersiz kimlik");
  const name = b.name == null ? null : cleanName(b.name);
  if (b.name != null && !name) return bad(req, "takma ad 2–16 karakter olmalı; harf, rakam, boşluk, _ . - kullanılabilir");
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO players (id, name, hidden, created, updated) VALUES (?1, ?2, ?3, ?4, ?4)
    ON CONFLICT(id) DO UPDATE SET name = ?2, hidden = ?3, updated = ?4`).bind(b.id, name, b.hidden ? 1 : 0, now).run();
  return json(req, { ok: true, me: await myRank(env.DB, b.id) });
}

async function deletePlayer(req, env, url) {
  const id = url.searchParams.get("id");
  if (!validId(id)) return bad(req, "geçersiz kimlik");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM players WHERE id = ?").bind(id),
    env.DB.prepare("DELETE FROM level_results WHERE player_id = ?").bind(id),
    env.DB.prepare("DELETE FROM daily_scores WHERE player_id = ?").bind(id)
  ]);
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
  return json(req, { ok: true, verified: true, won, stars, score: s.score, me: await myRank(env.DB, b.id) });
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
  await env.DB.prepare(`INSERT INTO daily_scores (day, player_id, score, updated) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT(day, player_id) DO UPDATE SET score = MAX(score, ?3), updated = ?4`).bind(b.day, b.id, score, now).run();
  return json(req, { ok: true, verified: true, score, me: await myDailyRank(env.DB, b.day, b.id) });
}

async function myDailyRank(db, day, id) {
  const me = await db.prepare(`SELECT d.score, p.name, p.hidden FROM daily_scores d JOIN players p ON p.id = d.player_id
    WHERE d.day = ? AND d.player_id = ?`).bind(day, id).first();
  if (!me || !me.name || me.hidden) return null;
  const r = await db.prepare(`SELECT COUNT(*) + 1 AS rank FROM daily_scores d JOIN players p ON p.id = d.player_id
    WHERE d.day = ? AND p.hidden = 0 AND p.name IS NOT NULL AND d.score > ?`).bind(day, me.score).first();
  return { rank: r.rank, name: me.name, score: me.score };
}

async function getLeaderboard(req, env, url) {
  const rows = await env.DB.prepare(`SELECT name, max_level, stars, total_score FROM players
    WHERE hidden = 0 AND name IS NOT NULL AND max_level > 0
    ORDER BY max_level DESC, stars DESC, total_score DESC LIMIT ?`).bind(TOP).all();
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM players WHERE hidden = 0 AND name IS NOT NULL AND max_level > 0").first();
  const id = url.searchParams.get("id");
  return json(req, { ok: true, top: rows.results, players: total.n, me: validId(id) ? await myRank(env.DB, id) : null });
}

async function getDaily(req, env, url) {
  const day = url.searchParams.get("day") || todayUTC();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return bad(req, "geçersiz gün");
  const rows = await env.DB.prepare(`SELECT p.name, d.score FROM daily_scores d JOIN players p ON p.id = d.player_id
    WHERE d.day = ? AND p.hidden = 0 AND p.name IS NOT NULL ORDER BY d.score DESC LIMIT ?`).bind(day, TOP).all();
  const id = url.searchParams.get("id");
  return json(req, { ok: true, day, top: rows.results, me: validId(id) ? await myDailyRank(env.DB, day, id) : null });
}

async function getStats(req, env) {
  const rows = await env.DB.prepare("SELECT level, attempts, wins FROM level_stats ORDER BY level").all();
  return json(req, { ok: true, levels: rows.results });
}

// Tablolar yoksa kur (her yeni Worker örneğinde bir kez; CREATE ... IF NOT EXISTS zararsız)
let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    const stmts = SCHEMA.split("\n").filter(l => !l.trim().startsWith("--")).join("\n")
      .split(";").map(x => x.trim()).filter(Boolean);
    schemaReady = db.batch(stmts.map(sql => db.prepare(sql))).catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    if (m === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
    try {
      await ensureSchema(env.DB);
      if (p === "/api/player" && m === "POST") return await postPlayer(req, env);
      if (p === "/api/player" && m === "DELETE") return await deletePlayer(req, env, url);
      if (p === "/api/result" && m === "POST") return await postResult(req, env);
      if (p === "/api/daily" && m === "POST") return await postDaily(req, env);
      if (p === "/api/daily" && m === "GET") return await getDaily(req, env, url);
      if (p === "/api/leaderboard" && m === "GET") return await getLeaderboard(req, env, url);
      if (p === "/api/stats" && m === "GET") return await getStats(req, env);
      if (p === "/" || p === "/api") return json(req, { ok: true, service: "pi-puzzle-api" });
      return bad(req, "bulunamadı", 404);
    } catch (e) {
      return bad(req, "sunucu hatası", 500);
    }
  }
};
