import { isLocalDiskEnabled, localDiskDisabledResponse, rescanFolders } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  let body: { id?: string } = {};
  try {
    body = (await req.json()) as { id?: string };
  } catch {
    body = {};
  }
  const result = rescanFolders(body.id ? String(body.id) : undefined);
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: result.status });
  }
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
