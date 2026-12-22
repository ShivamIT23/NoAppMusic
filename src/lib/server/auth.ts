import crypto from 'crypto';
import { cookies } from 'next/headers';
import { d1Execute, d1First, DEFAULT_PRICING_PLANS, ensureD1Schema, isD1Configured } from './d1';

export const SESSION_COOKIE_NAME = 'noappmusic_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: number;
}

export interface PlanSummary {
  id: string;
  name: string;
  slug: string;
  priceMonthlyCents: number;
  currency: string;
  storageLimitBytes: number;
  playlistLimit: number;
  description: string;
  features: string[];
  isPopular: boolean;
}

export interface UserEntitlements {
  plan: PlanSummary;
  subscriptionStatus: string;
  currentPeriodEnd: number | null;
  storageUsedBytes: number;
  playlistCount: number;
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashSessionToken(token: string): string {
  const secret = process.env.AUTH_SECRET || 'noappmusic-dev-secret';
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: number }> {
  await ensureD1Schema();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await d1Execute(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    [generateId('ses'), userId, tokenHash, expiresAt, now]
  );
  return { token, expiresAt };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!isD1Configured() || !token) return;
  await ensureD1Schema();
  await d1Execute(`DELETE FROM sessions WHERE token_hash = ?`, [hashSessionToken(token)]);
}

function readTokenFromRequest(req?: Request): string | null {
  if (!req) return null;
  const cookieHeader = req.headers.get('cookie') || '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionUser(req?: Request): Promise<AuthUser | null> {
  if (!isD1Configured()) return null;
  await ensureD1Schema();

  let token = readTokenFromRequest(req);
  if (!token) {
    try {
      const store = await cookies();
      token = store.get(SESSION_COOKIE_NAME)?.value || null;
    } catch {
      token = null;
    }
  }
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const row = await d1First<{
    id: string;
    name: string;
    email: string;
    role: string;
    created_at: number;
    expires_at: number;
  }>(
    `SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
     LIMIT 1`,
    [tokenHash]
  );

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    await d1Execute(`DELETE FROM sessions WHERE token_hash = ?`, [tokenHash]);
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at
  };
}

export function isHttpsRequest(req?: Request): boolean {
  if (!req) return process.env.VERCEL === '1';
  const proto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (proto === 'http') return false;
  return req.url.startsWith('https://');
}

export function buildSessionCookieHeader(
  token: string,
  maxAgeSec = SESSION_TTL_MS / 1000,
  req?: Request
): string {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(req?: Request): string {
  return buildSessionCookieHeader('', 0, req);
}

export async function getUserEntitlements(userId: string): Promise<UserEntitlements> {
  await ensureD1Schema();

  const subRow = await d1First<{
    status: string;
    current_period_end: number;
    id: string;
    name: string;
    slug: string;
    price_monthly_cents: number;
    currency: string;
    storage_limit_bytes: number;
    playlist_limit: number;
    description: string;
    features_json: string;
    is_popular: number;
  }>(
    `SELECT s.status, s.current_period_end,
            p.id, p.name, p.slug, p.price_monthly_cents, p.currency,
            p.storage_limit_bytes, p.playlist_limit, p.description, p.features_json, p.is_popular
     FROM user_subscriptions s
     JOIN pricing_plans p ON p.id = s.plan_id
     WHERE s.user_id = ?
     LIMIT 1`,
    [userId]
  );

  const fallback = DEFAULT_PRICING_PLANS[0];
  let plan: PlanSummary = {
    id: fallback.id,
    name: fallback.name,
    slug: fallback.slug,
    priceMonthlyCents: fallback.price_monthly_cents,
    currency: fallback.currency,
    storageLimitBytes: fallback.storage_limit_bytes,
    playlistLimit: fallback.playlist_limit,
    description: fallback.description,
    features: fallback.features,
    isPopular: Boolean(fallback.is_popular)
  };
  let subscriptionStatus = 'active';
  let currentPeriodEnd: number | null = null;

  if (subRow && subRow.status === 'active' && subRow.current_period_end > Date.now()) {
    let features: string[] = [];
    try {
      features = JSON.parse(subRow.features_json) as string[];
    } catch {
      features = [];
    }
    plan = {
      id: subRow.id,
      name: subRow.name,
      slug: subRow.slug,
      priceMonthlyCents: subRow.price_monthly_cents,
      currency: subRow.currency,
      storageLimitBytes: subRow.storage_limit_bytes,
      playlistLimit: subRow.playlist_limit,
      description: subRow.description,
      features,
      isPopular: Boolean(subRow.is_popular)
    };
    subscriptionStatus = subRow.status;
    currentPeriodEnd = subRow.current_period_end;
  }

  const usageRow = await d1First<{ used: number }>(
    `SELECT COALESCE(SUM(ct.size_bytes), 0) AS used
     FROM user_cloud_tracks uct
     JOIN cloud_tracks ct ON ct.sha256 = uct.sha256
     WHERE uct.user_id = ?`,
    [userId]
  );

  const plRow = await d1First<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM playlists WHERE user_id = ?`,
    [userId]
  );

  return {
    plan,
    subscriptionStatus,
    currentPeriodEnd,
    storageUsedBytes: Number(usageRow?.used || 0),
    playlistCount: Number(plRow?.cnt || 0)
  };
}
