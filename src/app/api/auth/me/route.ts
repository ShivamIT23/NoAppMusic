import { getSessionUser, getUserEntitlements } from '@/lib/server/auth';
import { isD1Configured } from '@/lib/server/d1';
import { isR2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const configured = {
    d1: isD1Configured(),
    r2: isR2Configured(),
    demoBilling: process.env.ENABLE_DEMO_BILLING === 'true'
  };

  if (!configured.d1) {
    return Response.json(
      { ok: true, user: null, entitlements: null, configured },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const user = await getSessionUser(req);
    if (!user) {
      return Response.json(
        { ok: true, user: null, entitlements: null, configured },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const entitlements = await getUserEntitlements(user.id);
    return Response.json(
      { ok: true, user, entitlements, configured },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not fetch session';
    return Response.json({ ok: false, error: msg, configured }, { status: 500 });
  }
}
