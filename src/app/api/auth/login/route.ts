import {
  buildSessionCookieHeader,
  createSession,
  getUserEntitlements,
  verifyPassword
} from '@/lib/server/auth';
import { d1First, d1NotConfiguredResponse, ensureD1Schema, isD1Configured } from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();

  let body: { email?: string; password?: string } = {};
  try {
    body = (await req.json()) as { email?: string; password?: string };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON request body' }, { status: 400 });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!email || !password) {
    return Response.json({ ok: false, error: 'Email and password are required' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const user = await d1First<{
      id: string;
      name: string;
      email: string;
      role: string;
      password_hash: string;
      password_salt: string;
      created_at: number;
    }>(
      `SELECT id, name, email, role, password_hash, password_salt, created_at
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email]
    );

    if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
      return Response.json({ ok: false, error: 'Invalid email or password' }, { status: 401 });
    }

    const { token } = await createSession(user.id);
    const entitlements = await getUserEntitlements(user.id);

    return Response.json(
      {
        ok: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.created_at
        },
        entitlements
      },
      {
        headers: {
          'Set-Cookie': buildSessionCookieHeader(token, undefined, req),
          'Cache-Control': 'no-store'
        }
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Login failed';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
