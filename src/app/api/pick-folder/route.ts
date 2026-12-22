import { isLocalDiskEnabled, localDiskDisabledResponse, pickNativeFolder } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  let body: { initialDir?: string } = {};
  try {
    body = (await req.json()) as { initialDir?: string };
  } catch {
    body = {};
  }
  const result = await pickNativeFolder(String(body.initialDir || ''));
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: result.status });
  }
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
