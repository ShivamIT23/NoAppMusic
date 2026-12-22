import crypto from 'crypto';
import { generateId, getSessionUser, getUserEntitlements } from '@/lib/server/auth';
import {
  d1Execute,
  d1First,
  d1NotConfiguredResponse,
  ensureD1Schema,
  isD1Configured
} from '@/lib/server/d1';
import { extFromMimeOrName, isR2Configured, r2NotConfiguredResponse, uploadToR2 } from '@/lib/server/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB per file

export async function POST(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();
  if (!isR2Configured()) return r2NotConfiguredResponse();

  const user = await getSessionUser(req);
  if (!user) return Response.json({ ok: false, error: 'Please log in to upload music to cloud' }, { status: 401 });

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return Response.json({ ok: false, error: 'Expected multipart/form-data upload' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return Response.json({ ok: false, error: 'Audio file is required' }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ ok: false, error: 'File must be between 1 byte and 100 MB' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    const title = String(formData.get('title') || file.name.replace(/\.[^/.]+$/, '')).trim().slice(0, 120);
    const artistName = String(formData.get('artistName') || 'Local Artist').trim().slice(0, 120);
    const albumName = String(formData.get('albumName') || 'Cloud Upload').trim().slice(0, 120);
    const duration = Math.max(0, Math.round(Number(formData.get('duration') || 180)));
    const mimeType = file.type || 'audio/mpeg';

    // Check if another user already uploaded the exact same music (by SHA-256)
    const existing = await d1First<{
      sha256: string;
      r2_key: string;
      size_bytes: number;
      mime_type: string;
      duration: number;
    }>(`SELECT sha256, r2_key, size_bytes, mime_type, duration FROM cloud_tracks WHERE sha256 = ? LIMIT 1`, [sha256]);

    const userLink = await d1First<{ id: string }>(
      `SELECT id FROM user_cloud_tracks WHERE user_id = ? AND sha256 = ? LIMIT 1`,
      [user.id, sha256]
    );

    if (!userLink) {
      const entitlements = await getUserEntitlements(user.id);
      if (entitlements.storageUsedBytes + file.size > entitlements.plan.storageLimitBytes) {
        return Response.json(
          {
            ok: false,
            code: 'QUOTA_EXCEEDED',
            error: `Storage quota exceeded for your ${entitlements.plan.name} plan. Upgrade on /pricing to save more music.`
          },
          { status: 402 }
        );
      }
    }

    let deduplicated = false;
    const now = Date.now();

    if (existing) {
      // Reuse existing R2 object — ZERO duplicate storage!
      deduplicated = true;
    } else {
      const ext = extFromMimeOrName(mimeType, file.name);
      const r2Key = `tracks/${sha256}.${ext}`;
      await uploadToR2(r2Key, buffer, mimeType);
      await d1Execute(
        `INSERT INTO cloud_tracks (sha256, r2_key, mime_type, size_bytes, title, artist_name, album_name, duration, upload_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [sha256, r2Key, mimeType, file.size, title, artistName, albumName, duration, now]
      );
    }

    if (!userLink) {
      await d1Execute(
        `INSERT INTO user_cloud_tracks (id, user_id, sha256, title, artist_name, album_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [generateId('uct'), user.id, sha256, title, artistName, albumName, now]
      );
      if (existing) {
        await d1Execute(
          `UPDATE cloud_tracks SET upload_count = upload_count + 1 WHERE sha256 = ?`,
          [sha256]
        );
      }
    }

    return Response.json(
      {
        ok: true,
        deduplicated,
        track: {
          id: `cld-${sha256.slice(0, 16)}`,
          sha256,
          title,
          artistName,
          albumName,
          duration: existing?.duration ?? duration,
          sizeBytes: existing?.size_bytes ?? file.size,
          mimeType: existing?.mime_type ?? mimeType,
          streamUrl: `/api/cloud/stream/${sha256}`
        }
      },
      { status: deduplicated ? 200 : 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Cloud upload failed';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
