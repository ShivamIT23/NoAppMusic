-- ==========================================================================
-- NoAppMusic — Cloudflare D1 (SQLite) Schema
-- Database name: noappmusic
-- Database ID:   dd87e046-de8f-4a7f-b7e5-024c1e39a4cc
-- Apply via:     npx wrangler d1 execute noappmusic --remote --file=db/schema.sql
-- ==========================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS pricing_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  price_monthly_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  storage_limit_bytes INTEGER NOT NULL,
  playlist_limit INTEGER NOT NULL, -- -1 means unlimited
  description TEXT NOT NULL,
  features_json TEXT NOT NULL,
  is_popular INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'canceled' | 'past_due'
  current_period_start INTEGER NOT NULL,
  current_period_end INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES pricing_plans(id)
);

CREATE INDEX IF NOT EXISTS idx_user_subs_plan ON user_subscriptions(plan_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL, -- 'paid' | 'pending' | 'failed'
  provider TEXT NOT NULL DEFAULT 'manual', -- 'stripe' | 'razorpay' | 'demo' | 'manual'
  provider_ref TEXT,
  period_start INTEGER NOT NULL,
  period_end INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES pricing_plans(id)
);

CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);

CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#1ed760',
  cover TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  track_ids_json TEXT NOT NULL DEFAULT '[]',
  tracks_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_playlists_user ON playlists(user_id);

-- Content-addressed cloud audio storage (one R2 object per unique SHA-256 hash!)
CREATE TABLE IF NOT EXISTS cloud_tracks (
  sha256 TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  title TEXT NOT NULL,
  artist_name TEXT NOT NULL DEFAULT 'Local Artist',
  album_name TEXT NOT NULL DEFAULT 'Cloud Upload',
  duration INTEGER NOT NULL DEFAULT 180,
  upload_count INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

-- Many-to-many link so multiple users share identical music without duplicate R2 storage
CREATE TABLE IF NOT EXISTS user_cloud_tracks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  title TEXT NOT NULL,
  artist_name TEXT NOT NULL DEFAULT 'Local Artist',
  album_name TEXT NOT NULL DEFAULT 'Cloud Upload',
  created_at INTEGER NOT NULL,
  UNIQUE(user_id, sha256),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (sha256) REFERENCES cloud_tracks(sha256) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_uct_user ON user_cloud_tracks(user_id);
CREATE INDEX IF NOT EXISTS idx_uct_sha ON user_cloud_tracks(sha256);

-- Editable site content managed via admin API (/api/admin/site-content/{id})
CREATE TABLE IF NOT EXISTS site_content (
  id TEXT PRIMARY KEY,
  content_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Dedicated admin accounts (separate from listener users)
CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'superadmin', -- 'superadmin' | 'editor'
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_id TEXT,
  admin_email TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC);

-- Seed 3 monthly pricing plans
INSERT OR IGNORE INTO pricing_plans (
  id, name, slug, price_monthly_cents, currency, storage_limit_bytes, playlist_limit,
  description, features_json, is_popular, sort_order, active, created_at
) VALUES
(
  'free',
  'Free',
  'free',
  0,
  'USD',
  104857600,
  5,
  'Play local folders offline forever with starter cloud sync.',
  '["Unlimited local offline playback","Up to 5 synced playlists","Up to 20 songs upload","5-band EQ, visualizer & synced lyrics","Black & white + 6 accent themes"]',
  0,
  1,
  1,
  1766400000000
),
(
  'plus',
  'Plus',
  'plus',
  499,
  'USD',
  10737418240,
  -1,
  'Sync unlimited playlists and back up your favorite songs across devices.',
  '["Everything in Free","Unlimited synced playlists","100 songs upload","Cross-device streaming","JSON & M3U playlist export"]',
  1,
  2,
  1,
  1766400000000
),
(
  'pro',
  'Pro',
  'pro',
  999,
  'USD',
  107374182400,
  -1,
  'Built for large lossless FLAC/WAV libraries and power listeners.',
  '["Everything in Plus","200 songs upload","Lossless FLAC & WAV backup","Unlimited synced playlists & export","Priority streaming & early features"]',
  0,
  3,
  1,
  1766400000000
);
