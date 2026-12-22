import { generateId, getSessionUser, getUserEntitlements } from '@/lib/server/auth';
import { d1Execute, d1First, d1NotConfiguredResponse, ensureD1Schema, isD1Configured } from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isD1Configured()) return d1NotConfiguredResponse();

  const user = await getSessionUser(req);
  if (!user) {
    return Response.json({ ok: false, error: 'Please log in to subscribe to a plan' }, { status: 401 });
  }

  let body: { planId?: string; paymentRef?: string; provider?: string } = {};
  try {
    body = (await req.json()) as { planId?: string; paymentRef?: string; provider?: string };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON request body' }, { status: 400 });
  }

  const planId = String(body.planId || '').trim();
  if (!planId) {
    return Response.json({ ok: false, error: 'planId is required' }, { status: 400 });
  }

  try {
    await ensureD1Schema();
    const plan = await d1First<{
      id: string;
      name: string;
      price_monthly_cents: number;
      currency: string;
    }>(
      `SELECT id, name, price_monthly_cents, currency FROM pricing_plans WHERE id = ? AND active = 1 LIMIT 1`,
      [planId]
    );
    if (!plan) {
      return Response.json({ ok: false, error: 'Pricing plan not found' }, { status: 404 });
    }

    const demoBillingEnabled = process.env.ENABLE_DEMO_BILLING === 'true';
    const hasPaymentRef = Boolean(body.paymentRef && body.paymentRef.trim().length > 0);
    if (plan.price_monthly_cents > 0 && !demoBillingEnabled && !hasPaymentRef) {
      return Response.json(
        {
          ok: false,
          code: 'PAYMENT_GATEWAY_REQUIRED',
          error:
            'Paid checkout requires a verified payment reference or ENABLE_DEMO_BILLING=true for testing.'
        },
        { status: 402 }
      );
    }

    const now = Date.now();
    const periodEnd = now + 30 * 24 * 60 * 60 * 1000;
    const provider = plan.price_monthly_cents === 0
      ? 'free'
      : hasPaymentRef
        ? String(body.provider || 'manual').slice(0, 32)
        : 'demo';
    const providerRef = hasPaymentRef
      ? String(body.paymentRef).trim().slice(0, 128)
      : `${provider}_${now}`;

    const paymentId = generateId('pay');
    await d1Execute(
      `INSERT INTO payments (id, user_id, plan_id, amount_cents, currency, status, provider, provider_ref, period_start, period_end, created_at)
       VALUES (?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, ?)`,
      [paymentId, user.id, plan.id, plan.price_monthly_cents, plan.currency, provider, providerRef, now, periodEnd, now]
    );

    const existingSub = await d1First<{ id: string }>(
      `SELECT id FROM user_subscriptions WHERE user_id = ? LIMIT 1`,
      [user.id]
    );
    if (existingSub) {
      await d1Execute(
        `UPDATE user_subscriptions
         SET plan_id = ?, status = 'active', current_period_start = ?, current_period_end = ?, updated_at = ?
         WHERE user_id = ?`,
        [plan.id, now, periodEnd, now, user.id]
      );
    } else {
      await d1Execute(
        `INSERT INTO user_subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
        [generateId('sub'), user.id, plan.id, now, periodEnd, now, now]
      );
    }

    const entitlements = await getUserEntitlements(user.id);
    return Response.json(
      {
        ok: true,
        payment: {
          id: paymentId,
          planId: plan.id,
          planName: plan.name,
          amountCents: plan.price_monthly_cents,
          currency: plan.currency,
          provider,
          providerRef,
          periodEnd
        },
        entitlements
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Checkout failed';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
