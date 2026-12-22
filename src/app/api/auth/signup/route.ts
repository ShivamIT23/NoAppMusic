import {
  buildSessionCookieHeader,
  createSession,
  generateId,
  getUserEntitlements,
  hashPassword
} from '@/lib/server/auth';
import { d1Execute, d1First, d1NotConfiguredResponse, ensureD1Schema, isD1Configured } from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();

  let body: { name?: string; email?: string; password?: string } = {};
  try {
    body = (await req.json()) as { name?: string; email?: string; password?: string };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON request body' }, { status: 400 });
  }

  const name = String(body.name || '').trim().slice(0, 60);
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!name) {
    return Response.json({ ok: false, error: 'Please enter your name' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ ok: false, error: 'Please enter a valid email address' }, { status: 400 });
  }
  if (password.length < 6) {
    return Response.json({ ok: false, error: 'Password must be at least 6 characters' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const existing = await d1First<{ id: string }>(`SELECT id FROM users WHERE email = ? LIMIT 1`, [email]);
    if (existing) {
      return Response.json({ ok: false, error: 'An account with this email already exists' }, { status: 409 });
    }

    const userId = generateId('usr');
    const now = Date.now();
    const { hash, salt } = hashPassword(password);

    await d1Execute(
      `INSERT INTO users (id, name, email, password_hash, password_salt, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', ?, ?)`,
      [userId, name, email, hash, salt, now, now]
    );

    const periodEnd = now + 30 * 24 * 60 * 60 * 1000;
    await d1Execute(
      `INSERT INTO user_subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, created_at, updated_at)
       VALUES (?, ?, 'free', 'active', ?, ?, ?, ?)`,
      [generateId('sub'), userId, now, periodEnd, now, now]
    );

    const { token } = await createSession(userId);
    const entitlements = await getUserEntitlements(userId);

    return Response.json(
      {
        ok: true,
        user: { id: userId, name, email, role: 'user', createdAt: now },
        entitlements
      },
      {
        status: 201,
        headers: {
          'Set-Cookie': buildSessionCookieHeader(token, undefined, req),
          'Cache-Control': 'no-store'
        }
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Signup failed';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
