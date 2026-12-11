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

-- Günlük bulmacada oyuncunun en iyi oyununun hamle listesi ("birincinin oyununu izle")
CREATE TABLE IF NOT EXISTS daily_replays (
  day       TEXT NOT NULL,
  player_id TEXT NOT NULL,
  moves     TEXT NOT NULL,                   -- JSON hamle listesi
  PRIMARY KEY (day, player_id)
);

-- Haftalık turnuva: oyuncunun her tahtadaki en iyi skoru (+ hamleleri)
CREATE TABLE IF NOT EXISTS weekly_scores (
  week      TEXT NOT NULL,                   -- 2026-W50
  player_id TEXT NOT NULL,
  board     INTEGER NOT NULL,                -- 0..6
  score     INTEGER NOT NULL,
  moves     TEXT NOT NULL,
  updated   INTEGER NOT NULL,
  PRIMARY KEY (week, player_id, board)
);
CREATE INDEX IF NOT EXISTS idx_weekly ON weekly_scores (week, player_id);

-- Arkadaş grupları
CREATE TABLE IF NOT EXISTS groups (
  code    TEXT PRIMARY KEY,                  -- 6 karakter davet kodu
  name    TEXT NOT NULL,
  owner   TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS group_members (
  code      TEXT NOT NULL,
  player_id TEXT NOT NULL,
  joined    INTEGER NOT NULL,
  PRIMARY KEY (code, player_id)
);
CREATE INDEX IF NOT EXISTS idx_gm_player ON group_members (player_id);

-- Rozetler (sunucuda doğrulanmış oyunlardan kazanılır)
CREATE TABLE IF NOT EXISTS badges (
  player_id TEXT NOT NULL,
  badge     TEXT NOT NULL,
  at        INTEGER NOT NULL,
  PRIMARY KEY (player_id, badge)
);

-- Etkinlik günlüğü (UTC gün × oyuncu): günlük aktif oyuncu, geri dönüş oranı
CREATE TABLE IF NOT EXISTS activity (
  day       TEXT NOT NULL,
  player_id TEXT NOT NULL,
  PRIMARY KEY (day, player_id)
);
CREATE INDEX IF NOT EXISTS idx_activity_player ON activity (player_id, day);

-- Matematik Kulesi: oyuncunun her kattaki en iyi sonucu (ana sıralamaya girmez)
CREATE TABLE IF NOT EXISTS tower_results (
  player_id  TEXT NOT NULL,
  floor      INTEGER NOT NULL,
  stars      INTEGER NOT NULL,
  best_left  INTEGER NOT NULL,              -- en çok kalan hamle
  updated    INTEGER NOT NULL,
  PRIMARY KEY (player_id, floor)
);

-- Anonim kat istatistiği (deneme / galibiyet): gerçek oyuncuya göre zorluk ayarı için
CREATE TABLE IF NOT EXISTS tower_stats (
  floor    INTEGER PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  wins     INTEGER NOT NULL DEFAULT 0
);

-- Kapanmış günlük/haftalık yarışlar (birinciye rozet bir kez verilir)
CREATE TABLE IF NOT EXISTS finalized (
  key TEXT PRIMARY KEY,                      -- d:2026-12-10 / w:2026-W50
  at  INTEGER NOT NULL
);

-- Benzersiz takma adlar: büyük/küçük harf, Türkçe harf, boşluk ve _ . - farkı aynı ad sayılır
CREATE TABLE IF NOT EXISTS name_keys (
  key       TEXT PRIMARY KEY,
  player_id TEXT NOT NULL UNIQUE
);

-- Cihazlar arası aktarım kodları (24 saat geçerli, tek kullanımlık)
CREATE TABLE IF NOT EXISTS transfers (
  code      TEXT PRIMARY KEY,               -- XXXXXXXX (gösterimde XXXX-XXXX)
  player_id TEXT NOT NULL,
  data      TEXT NOT NULL,                  -- {progress, settings} JSON
  expires   INTEGER NOT NULL
);
