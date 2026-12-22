import { getSessionUser } from '@/lib/server/auth';
import { d1All, d1NotConfiguredResponse, ensureD1Schema, isD1Configured } from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  try {
    await ensureD1Schema();
    const rows = await d1All<{
      sha256: string;
      title: string;
      artist_name: string;
      album_name: string;
      duration: number;
      size_bytes: number;
      mime_type: string;
      upload_count: number;
      created_at: number;
    }>(
      `SELECT uct.sha256, uct.title, uct.artist_name, uct.album_name,
              ct.duration, ct.size_bytes, ct.mime_type, ct.upload_count, uct.created_at
       FROM user_cloud_tracks uct
       JOIN cloud_tracks ct ON ct.sha256 = uct.sha256
       WHERE uct.user_id = ?
       ORDER BY uct.created_at DESC`,
      [user.id]
    );

    return Response.json(
      {
        ok: true,
        tracks: rows.map(r => ({
          id: `cld-${r.sha256.slice(0, 16)}`,
          sha256: r.sha256,
          title: r.title,
          artistName: r.artist_name,
          albumName: r.album_name,
          duration: r.duration,
          sizeBytes: r.size_bytes,
          mimeType: r.mime_type,
          sharedByUsers: r.upload_count,
          streamUrl: `/api/cloud/stream/${r.sha256}`,
          createdAt: r.created_at
        }))
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to list cloud tracks';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
