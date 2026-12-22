import { addFolderPath, isLocalDiskEnabled, localDiskDisabledResponse } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  let body: { path?: string } = {};
  try {
    body = (await req.json()) as { path?: string };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const result = addFolderPath(String(body.path || ''));
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: result.status });
  }
  return Response.json({ ok: true, folder: result.folder }, { headers: { 'Cache-Control': 'no-store' } });
}
