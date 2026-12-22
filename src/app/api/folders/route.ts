import { getFolders, isLocalDiskEnabled, localDiskDisabledResponse } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isLocalDiskEnabled()) return localDiskDisabledResponse();
  return Response.json(
    { ok: true, folders: getFolders() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
