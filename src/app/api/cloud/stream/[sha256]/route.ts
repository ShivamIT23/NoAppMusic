import { getSessionUser } from '@/lib/server/auth';
import { d1First, d1NotConfiguredResponse, ensureD1Schema, isD1Configured } from '@/lib/server/d1';
import { getR2ObjectResponse, isR2Configured, r2NotConfiguredResponse } from '@/lib/server/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ sha256: string }> }
) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  if (!isR2Configured()) return r2NotConfiguredResponse();

  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { sha256 } = await context.params;
  if (!/^[0-9a-f]{64}$/i.test(sha256)) {
    return Response.json({ ok: false, error: 'Invalid track hash' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const row = await d1First<{ r2_key: string; mime_type: string }>(
      `SELECT ct.r2_key, ct.mime_type
       FROM user_cloud_tracks uct
       JOIN cloud_tracks ct ON ct.sha256 = uct.sha256
       WHERE uct.user_id = ? AND uct.sha256 = ?
       LIMIT 1`,
      [user.id, sha256.toLowerCase()]
    );
    if (!row) {
      return new Response('Cloud track not found', { status: 404 });
    }
    return await getR2ObjectResponse(row.r2_key, req.headers.get('range'), row.mime_type);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to stream cloud track';
    return new Response(msg, { status: 500 });
  }
}
