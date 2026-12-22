import { getSessionUser } from '@/lib/server/auth';
import {
  d1Execute,
  d1First,
  d1NotConfiguredResponse,
  ensureD1Schema,
  isD1Configured
} from '@/lib/server/d1';
import { deleteFromR2, isR2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ sha256: string }> }
) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { sha256 } = await context.params;
  if (!/^[0-9a-f]{64}$/i.test(sha256)) {
    return Response.json({ ok: false, error: 'Invalid track hash' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const hash = sha256.toLowerCase();
    await d1Execute(`DELETE FROM user_cloud_tracks WHERE user_id = ? AND sha256 = ?`, [user.id, hash]);

    // Reference-counted cleanup: only remove the R2 object if NO user still owns it!
    const remaining = await d1First<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM user_cloud_tracks WHERE sha256 = ?`,
      [hash]
    );
    const refCount = Number(remaining?.cnt || 0);
    if (refCount === 0) {
      const ct = await d1First<{ r2_key: string }>(
        `SELECT r2_key FROM cloud_tracks WHERE sha256 = ? LIMIT 1`,
        [hash]
      );
      if (ct && isR2Configured()) {
        await deleteFromR2(ct.r2_key).catch(() => {});
      }
      await d1Execute(`DELETE FROM cloud_tracks WHERE sha256 = ?`, [hash]);
    } else {
      await d1Execute(`UPDATE cloud_tracks SET upload_count = ? WHERE sha256 = ?`, [refCount, hash]);
    }

    return Response.json({ ok: true, deletedSha256: hash, remainingRefs: refCount });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to remove cloud track';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
