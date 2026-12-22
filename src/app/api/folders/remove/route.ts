import { isLocalDiskEnabled, localDiskDisabledResponse, removeFolderById } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  let body: { id?: string } = {};
  try {
    body = (await req.json()) as { id?: string };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const result = removeFolderById(String(body.id || ''));
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: result.status });
  }
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
