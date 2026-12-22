import { generateId, getSessionUser, getUserEntitlements } from '@/lib/server/auth';
import {
  d1All,
  d1Execute,
  d1First,
  d1NotConfiguredResponse,
  ensureD1Schema,
  isD1Configured
} from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface IncomingPlaylist {
  id?: string;
  name?: string;
  description?: string;
  color?: string;
  cover?: string;
  pinned?: boolean;
  trackIds?: string[];
  tracks?: unknown[];
}

export async function GET(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  try {
    await ensureD1Schema();
    const rows = await d1All<{
      id: string;
      name: string;
      description: string;
      color: string;
      cover: string;
      pinned: number;
      track_ids_json: string;
      tracks_json: string;
      created_at: number;
      updated_at: number;
    }>(
      `SELECT id, name, description, color, cover, pinned, track_ids_json, tracks_json, created_at, updated_at
       FROM playlists
       WHERE user_id = ?
       ORDER BY pinned DESC, updated_at DESC`,
      [user.id]
    );

    const playlists = rows.map(r => {
      let trackIds: string[] = [];
      let tracks: unknown[] = [];
      try { trackIds = JSON.parse(r.track_ids_json) as string[]; } catch {}
      try { tracks = JSON.parse(r.tracks_json) as unknown[]; } catch {}
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        creator: user.name,
        color: r.color,
        cover: r.cover,
        pinned: Boolean(r.pinned),
        trackIds,
        tracks,
        createdAt: r.created_at,
        updatedAt: r.updated_at
      };
    });

    return Response.json({ ok: true, playlists }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load playlists';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Please log in to sync playlists' }, { status: 401 });

  let body: { playlist?: IncomingPlaylist; playlists?: IncomingPlaylist[] } = {};
  try {
    body = (await req.json()) as { playlist?: IncomingPlaylist; playlists?: IncomingPlaylist[] };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const incoming = Array.isArray(body.playlists)
    ? body.playlists
    : body.playlist
      ? [body.playlist]
      : [];

  if (!incoming.length) {
    return Response.json({ ok: false, error: 'No playlists provided' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const entitlements = await getUserEntitlements(user.id);
    const limit = entitlements.plan.playlistLimit;
    const now = Date.now();
    let synced = 0;
    let skipped = 0;

    for (const pl of incoming.slice(0, 100)) {
      const name = String(pl.name || '').trim().slice(0, 80);
      if (!name) continue;
      const plId = String(pl.id || generateId('pl')).slice(0, 80);
      const description = String(pl.description || '').slice(0, 500);
      const color = String(pl.color || '#1ed760').slice(0, 20);
      const cover = String(pl.cover || '').slice(0, 60000);
      const pinned = pl.pinned ? 1 : 0;
      const trackIds = Array.isArray(pl.trackIds) ? pl.trackIds.slice(0, 2000) : [];
      const tracks = Array.isArray(pl.tracks) ? pl.tracks.slice(0, 2000) : [];

      const existing = await d1First<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM playlists WHERE id = ? LIMIT 1`,
        [plId]
      );

      if (existing && existing.user_id === user.id) {
        await d1Execute(
          `UPDATE playlists
           SET name = ?, description = ?, color = ?, cover = ?, pinned = ?,
               track_ids_json = ?, tracks_json = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`,
          [name, description, color, cover, pinned, JSON.stringify(trackIds), JSON.stringify(tracks), now, plId, user.id]
        );
        synced++;
      } else {
        if (limit >= 0) {
          const countRow = await d1First<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM playlists WHERE user_id = ?`,
            [user.id]
          );
          if (Number(countRow?.cnt || 0) >= limit) {
            skipped++;
            continue;
          }
        }
        const safeId = existing ? generateId('pl') : plId;
        await d1Execute(
          `INSERT INTO playlists (id, user_id, name, description, color, cover, pinned, track_ids_json, tracks_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [safeId, user.id, name, description, color, cover, pinned, JSON.stringify(trackIds), JSON.stringify(tracks), now, now]
        );
        synced++;
      }
    }

    return Response.json(
      { ok: true, synced, skipped, playlistLimit: limit },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save playlists';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
