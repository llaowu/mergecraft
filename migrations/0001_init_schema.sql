CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url TEXT,
  bio TEXT,
  tutorial_completed INTEGER NOT NULL DEFAULT 0,
  tutorial_version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_idx ON users(username);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS material_packs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  levels_data BLOB NOT NULL,
  thumbnail_url TEXT,
  is_official INTEGER NOT NULL DEFAULT 0,
  is_public INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  tags BLOB,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS mp_author_idx ON material_packs(author_id);
CREATE INDEX IF NOT EXISTS mp_public_idx ON material_packs(is_public, is_official, created_at);

CREATE TABLE IF NOT EXISTS material_likes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES material_packs(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS material_likes_unique ON material_likes(user_id, material_id);

CREATE TABLE IF NOT EXISTS game_works (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_pack_id TEXT NOT NULL REFERENCES material_packs(id),
  config_data BLOB NOT NULL,
  thumbnail_url TEXT,
  is_public INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS gw_author_idx ON game_works(author_id);
CREATE INDEX IF NOT EXISTS gw_featured_idx ON game_works(is_featured, created_at);

CREATE TABLE IF NOT EXISTS work_likes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id TEXT NOT NULL REFERENCES game_works(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS work_likes_unique ON work_likes(user_id, work_id);

CREATE TABLE IF NOT EXISTS score_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id TEXT NOT NULL REFERENCES game_works(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  max_level_reached INTEGER NOT NULL,
  time_played INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS sr_work_score_idx ON score_records(work_id, score DESC);
CREATE INDEX IF NOT EXISTS sr_user_work_idx ON score_records(user_id, work_id);

CREATE TABLE IF NOT EXISTS tournaments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  work_id TEXT NOT NULL REFERENCES game_works(id),
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  participants INTEGER NOT NULL DEFAULT 0,
  prize_pool TEXT,
  rules TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS tournament_participants (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  best_score INTEGER NOT NULL DEFAULT 0,
  best_max_level INTEGER NOT NULL DEFAULT 0,
  best_time INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS tp_unique ON tournament_participants(tournament_id, user_id);
CREATE INDEX IF NOT EXISTS tp_score_idx ON tournament_participants(tournament_id, best_score DESC);

-- 第三方账号绑定表
CREATE TABLE IF NOT EXISTS oauth_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_user_id TEXT NOT NULL,
  provider_username TEXT,
  provider_avatar TEXT,
  access_token TEXT,
  refresh_token TEXT,
  expires_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE UNIQUE INDEX IF NOT EXISTS oauth_provider_unique ON oauth_accounts(provider, provider_user_id);
CREATE INDEX IF NOT EXISTS oauth_user_idx ON oauth_accounts(user_id);
