import { isLocalDiskEnabled } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(
    { ok: true, mode: isLocalDiskEnabled() ? 'local-server' : 'proxy-server' },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
