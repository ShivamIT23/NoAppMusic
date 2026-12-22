import { browseDirectory, isLocalDiskEnabled, localDiskDisabledResponse } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  const { searchParams } = new URL(req.url);
  const result = browseDirectory(searchParams.get('dir'));
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: result.status });
  }
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
