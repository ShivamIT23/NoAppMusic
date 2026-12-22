import { generateId, getSessionUser, getUserEntitlements } from '@/lib/server/auth';
import {
  d1Execute,
  d1First,
  d1NotConfiguredResponse,
  ensureD1Schema,
  isD1Configured
} from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Checks SHA-256 hash BEFORE uploading bytes to R2.
// If ANY user already uploaded this exact audio file, it links the existing R2 object with ZERO duplication!
export async function POST(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Please log in to save music to cloud' }, { status: 401 });

  let body: {
    sha256?: string;
    title?: string;
    artistName?: string;
    albumName?: string;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const sha256 = String(body.sha256 || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha256)) {
    return Response.json({ ok: false, error: 'Valid 64-char SHA-256 hex digest required' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const existing = await d1First<{
      sha256: string;
      r2_key: string;
      mime_type: string;
      size_bytes: number;
      title: string;
      artist_name: string;
      album_name: string;
      duration: number;
    }>(`SELECT * FROM cloud_tracks WHERE sha256 = ? LIMIT 1`, [sha256]);

    if (!existing) {
      return Response.json({ ok: true, exists: false }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const userLink = await d1First<{ id: string }>(
      `SELECT id FROM user_cloud_tracks WHERE user_id = ? AND sha256 = ? LIMIT 1`,
      [user.id, sha256]
    );

    const title = String(body.title || existing.title).trim().slice(0, 120);
    const artistName = String(body.artistName || existing.artist_name).trim().slice(0, 120);
    const albumName = String(body.albumName || existing.album_name).trim().slice(0, 120);

    if (!userLink) {
      const entitlements = await getUserEntitlements(user.id);
      if (entitlements.storageUsedBytes + existing.size_bytes > entitlements.plan.storageLimitBytes) {
        return Response.json(
          {
            ok: false,
            code: 'QUOTA_EXCEEDED',
            error: `Storage quota exceeded for your ${entitlements.plan.name} plan. Upgrade on /pricing to save more music.`
          },
          { status: 402 }
        );
      }
      await d1Execute(
        `INSERT INTO user_cloud_tracks (id, user_id, sha256, title, artist_name, album_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [generateId('uct'), user.id, sha256, title, artistName, albumName, Date.now()]
      );
      await d1Execute(
        `UPDATE cloud_tracks SET upload_count = upload_count + 1 WHERE sha256 = ?`,
        [sha256]
      );
    }

    return Response.json(
      {
        ok: true,
        exists: true,
        deduplicated: true,
        track: {
          id: `cld-${sha256.slice(0, 16)}`,
          sha256,
          title,
          artistName,
          albumName,
          duration: existing.duration,
          sizeBytes: existing.size_bytes,
          mimeType: existing.mime_type,
          streamUrl: `/api/cloud/stream/${sha256}`
        }
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Cloud dedup check failed';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
