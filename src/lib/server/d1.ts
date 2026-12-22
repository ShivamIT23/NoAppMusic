export interface D1Meta {
  changed_db?: boolean;
  changes?: number;
  duration?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
}

export interface D1ResultBlock<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: D1Meta;
}

interface D1ApiResponse<T> {
  success: boolean;
  errors?: Array<{ code: number; message: string }>;
  result?: D1ResultBlock<T>[];
}

const DEFAULT_DB_ID = 'dd87e046-de8f-4a7f-b7e5-024c1e39a4cc';

export function getD1Config() {
  return {
    accountId: (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim(),
    apiToken: (process.env.CLOUDFLARE_API_TOKEN || '').trim(),
    databaseId: (process.env.CLOUDFLARE_D1_DATABASE_ID || DEFAULT_DB_ID).trim(),
    databaseName: (process.env.CLOUDFLARE_D1_DATABASE_NAME || 'noappmusic').trim()
  };
}

export function isD1Configured(): boolean {
  const cfg = getD1Config();
  return Boolean(cfg.accountId && cfg.apiToken && cfg.databaseId);
}

export async function d1Query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<D1ResultBlock<T>> {
  const cfg = getD1Config();
  if (!cfg.accountId || !cfg.apiToken || !cfg.databaseId) {
    throw new Error(
      'Cloudflare D1 is not configured. Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, and CLOUDFLARE_D1_DATABASE_ID in .env.'
    );
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/d1/database/${encodeURIComponent(cfg.databaseId)}/query`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ sql, params }),
    cache: 'no-store'
  });

  const payload = (await res.json().catch(() => null)) as D1ApiResponse<T> | null;
  if (!res.ok || !payload || !payload.success) {
    const errMsg =
      payload?.errors?.map(e => e.message).join('; ') ||
      `Cloudflare D1 HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  return payload.result?.[0] || { results: [], success: true };
}

export async function d1All<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const block = await d1Query<T>(sql, params);
  return block.results || [];
}

export async function d1First<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await d1All<T>(sql, params);
  return rows[0] ?? null;
}

export async function d1Execute(sql: string, params: unknown[] = []): Promise<D1Meta> {
  const block = await d1Query(sql, params);
  return block.meta || {};
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS pricing_plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    price_monthly_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    storage_limit_bytes INTEGER NOT NULL,
    playlist_limit INTEGER NOT NULL,
    description TEXT NOT NULL,
    features_json TEXT NOT NULL,
    is_popular INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    plan_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    current_period_start INTEGER NOT NULL,
    current_period_end INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (plan_id) REFERENCES pricing_plans(id)
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'manual',
    provider_ref TEXT,
    period_start INTEGER NOT NULL,
    period_end INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (plan_id) REFERENCES pricing_plans(id)
  )`,
  `CREATE TABLE IF NOT EXISTS playlists (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_playlists_user ON playlists(user_id)`,
  `CREATE TABLE IF NOT EXISTS cloud_tracks (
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
  )`,
  `CREATE TABLE IF NOT EXISTS user_cloud_tracks (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_uct_user ON user_cloud_tracks(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_uct_sha ON user_cloud_tracks(sha256)`
];

export const DEFAULT_PRICING_PLANS = [
  {
    id: 'free',
    name: 'Free',
    slug: 'free',
    price_monthly_cents: 0,
    currency: 'USD',
    storage_limit_bytes: 104857600, // 100 MB
    playlist_limit: 5,
    description: 'Play local folders offline forever with starter cloud sync.',
    features: [
      'Unlimited local offline playback',
      'Up to 5 synced playlists',
      'Up to 20 songs upload',
      '5-band EQ, visualizer & synced lyrics',
      'Black & white + 6 accent themes'
    ],
    is_popular: 0,
    sort_order: 1
  },
  {
    id: 'plus',
    name: 'Plus',
    slug: 'plus',
    price_monthly_cents: 499,
    currency: 'USD',
    storage_limit_bytes: 10737418240, // 10 GB
    playlist_limit: -1,
    description: 'Sync unlimited playlists and back up your favorite songs across devices.',
    features: [
      'Everything in Free',
      'Unlimited synced playlists',
      '100 songs upload',
      'Cross-device streaming',
      'JSON & M3U playlist export'
    ],
    is_popular: 1,
    sort_order: 2
  },
  {
    id: 'pro',
    name: 'Pro',
    slug: 'pro',
    price_monthly_cents: 999,
    currency: 'USD',
    storage_limit_bytes: 107374182400, // 100 GB
    playlist_limit: -1,
    description: 'Built for large lossless FLAC/WAV libraries and power listeners.',
    features: [
      'Everything in Plus',
      '200 songs upload',
      'Lossless FLAC & WAV backup',
      'Unlimited synced playlists & export',
      'Priority streaming & early features'
    ],
    is_popular: 0,
    sort_order: 3
  }
];

const globalForD1 = globalThis as typeof globalThis & {
  __noappmusicD1InitPromise?: Promise<void>;
};

export async function ensureD1Schema(): Promise<void> {
  if (!isD1Configured()) return;
  if (!globalForD1.__noappmusicD1InitPromise) {
    globalForD1.__noappmusicD1InitPromise = (async () => {
      for (const stmt of SCHEMA_STATEMENTS) {
        await d1Execute(stmt);
      }
      const now = Date.now();
      for (const plan of DEFAULT_PRICING_PLANS) {
        await d1Execute(
          `INSERT OR IGNORE INTO pricing_plans (
            id, name, slug, price_monthly_cents, currency, storage_limit_bytes, playlist_limit,
            description, features_json, is_popular, sort_order, active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            plan.id,
            plan.name,
            plan.slug,
            plan.price_monthly_cents,
            plan.currency,
            plan.storage_limit_bytes,
            plan.playlist_limit,
            plan.description,
            JSON.stringify(plan.features),
            plan.is_popular,
            plan.sort_order,
            now
          ]
        );
      }
    })().catch(err => {
      globalForD1.__noappmusicD1InitPromise = undefined;
      throw err;
    });
  }
  await globalForD1.__noappmusicD1InitPromise;
}

export function d1NotConfiguredResponse(): Response {
  return Response.json(
    {
      ok: false,
      code: 'D1_NOT_CONFIGURED',
      error:
        'Cloudflare D1 credentials are missing. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to your .env (DB ID dd87e046-de8f-4a7f-b7e5-024c1e39a4cc is pre-configured).'
    },
    { status: 503 }
  );
}
