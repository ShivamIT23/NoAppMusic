import { getOnlineTrending } from '@/lib/server/onlineMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const genre = searchParams.get('genre') || '';
  const limit = Number(searchParams.get('limit') || '24');
  try {
    const result = await getOnlineTrending(genre, limit);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not reach Audius';
    return Response.json({ ok: false, error: msg }, { status: 502 });
  }
}
