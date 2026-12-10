-- Pi Puzzle Party — D1 veritabanı şeması
-- Worker ilk istekte bu dosyayı otomatik çalıştırır (elle kurulum gerekmez).

CREATE TABLE IF NOT EXISTS players (
  id          TEXT PRIMARY KEY,              -- cihazda üretilen rastgele kimlik
  name        TEXT,                          -- takma ad (yoksa listede görünmez)
  hidden      INTEGER NOT NULL DEFAULT 0,    -- 1: oyuncu listede görünmek istemiyor
  max_level   INTEGER NOT NULL DEFAULT 0,    -- doğrulanmış en yüksek kazanılan seviye
  stars       INTEGER NOT NULL DEFAULT 0,
  total_score INTEGER NOT NULL DEFAULT 0,
  created     INTEGER NOT NULL,
  updated     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_players_rank ON players (hidden, max_level DESC, stars DESC, total_score DESC);

CREATE TABLE IF NOT EXISTS level_results (
  player_id  TEXT NOT NULL,
  level      INTEGER NOT NULL,
  best_score INTEGER NOT NULL,
  stars      INTEGER NOT NULL,
  updated    INTEGER NOT NULL,
  PRIMARY KEY (player_id, level)
);

CREATE TABLE IF NOT EXISTS daily_scores (
  day       TEXT NOT NULL,                   -- YYYY-MM-DD
  player_id TEXT NOT NULL,
  score     INTEGER NOT NULL,
  updated   INTEGER NOT NULL,
  PRIMARY KEY (day, player_id)
);
CREATE INDEX IF NOT EXISTS idx_daily ON daily_scores (day, score DESC);

-- Anonim, toplu istatistik (kişiye bağlı değil): hangi seviyede kaç deneme / kaç galibiyet
CREATE TABLE IF NOT EXISTS level_stats (
  level    INTEGER PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  wins     INTEGER NOT NULL DEFAULT 0
);

-- Yönetici tarafından listeden gizlenen oyuncular (oyuncu kendi verisini silse bile engel kalır)
CREATE TABLE IF NOT EXISTS blocked (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
