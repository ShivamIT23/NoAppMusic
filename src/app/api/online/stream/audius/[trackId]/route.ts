import { fetchAudiusStreamResponse } from '@/lib/server/onlineMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ trackId: string }> }
) {
  const { trackId } = await context.params;
  if (!/^[a-zA-Z0-9_-]+$/.test(trackId)) {
    return Response.json({ ok: false, error: 'Invalid Audius track ID' }, { status: 400 });
  }
  return fetchAudiusStreamResponse(trackId, req.headers.get('range'));
}
