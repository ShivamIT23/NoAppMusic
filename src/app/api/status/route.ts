import { getLocalServerStatus } from '@/lib/server/localMusic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(getLocalServerStatus(), {
    headers: { 'Cache-Control': 'no-store' }
  });
}
