import { getSessionUser } from '@/lib/server/auth';
import { d1Execute, d1NotConfiguredResponse, ensureD1Schema, isD1Configured } from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  try {
    await ensureD1Schema();
    await d1Execute(`DELETE FROM playlists WHERE id = ? AND user_id = ?`, [id, user.id]);
    return Response.json({ ok: true, deletedId: id }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to delete playlist';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
