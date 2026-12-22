import { getOnlineSearch } from '@/lib/server/onlineMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') || '';
  const provider = searchParams.get('provider') === 'itunes' ? 'itunes' : 'audius';
  const limit = Number(searchParams.get('limit') || '20');
  try {
    const result = await getOnlineSearch(q, provider, limit);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : `Could not reach ${provider}`;
    return Response.json({ ok: false, error: msg }, { status: 502 });
  }
}
