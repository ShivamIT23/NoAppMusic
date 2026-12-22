import fs from 'fs';
import {
  createNodeFileWebStream,
  getTrackPathMeta,
  isLocalDiskEnabled,
  localDiskDisabledResponse
} from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ trackId: string }> }
) {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  const { trackId } = await context.params;
  const meta = getTrackPathMeta(trackId);
  if (!meta || !fs.existsSync(meta.absPath)) {
    return new Response('Audio file not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain' }
    });
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(meta.absPath);
  } catch {
    return new Response('Audio file unavailable', {
      status: 404,
      headers: { 'Content-Type': 'text/plain' }
    });
  }

  const total = stat.size;
  const range = req.headers.get('range');

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` }
      });
    }
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? parseInt(m[2], 10) : total - 1;
    if (isNaN(start) || isNaN(end) || start >= total || end >= total || start > end) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` }
      });
    }
    const chunkSize = end - start + 1;
    return new Response(createNodeFileWebStream(meta.absPath, { start, end }), {
      status: 206,
      headers: {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': meta.mime,
        'Cache-Control': 'no-cache'
      }
    });
  }

  return new Response(createNodeFileWebStream(meta.absPath), {
    status: 200,
    headers: {
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Content-Type': meta.mime,
      'Cache-Control': 'no-cache'
    }
  });
}
