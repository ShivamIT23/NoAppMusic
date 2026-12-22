import {
  buildClearSessionCookieHeader,
  deleteSessionByToken,
  SESSION_COOKIE_NAME
} from '@/lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const cookieHeader = req.headers.get('cookie') || '';
  const match = cookieHeader
    .split(';')
    .map(p => p.trim())
    .find(p => p.startsWith(`${SESSION_COOKIE_NAME}=`));

  if (match) {
    const token = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
    await deleteSessionByToken(token).catch(() => {});
  }

  return Response.json(
    { ok: true },
    {
      headers: {
        'Set-Cookie': buildClearSessionCookieHeader(req),
        'Cache-Control': 'no-store'
      }
    }
  );
}
