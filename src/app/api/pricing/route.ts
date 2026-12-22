import {
  d1All,
  DEFAULT_PRICING_PLANS,
  ensureD1Schema,
  isD1Configured
} from '@/lib/server/d1';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isD1Configured()) {
    return Response.json(
      {
        ok: true,
        source: 'default',
        d1Configured: false,
        plans: DEFAULT_PRICING_PLANS.map(p => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          priceMonthlyCents: p.price_monthly_cents,
          currency: p.currency,
          storageLimitBytes: p.storage_limit_bytes,
          playlistLimit: p.playlist_limit,
          description: p.description,
          features: p.features,
          isPopular: Boolean(p.is_popular)
        }))
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await ensureD1Schema();
    const rows = await d1All<{
      id: string;
      name: string;
      slug: string;
      price_monthly_cents: number;
      currency: string;
      storage_limit_bytes: number;
      playlist_limit: number;
      description: string;
      features_json: string;
      is_popular: number;
      sort_order: number;
    }>(
      `SELECT id, name, slug, price_monthly_cents, currency, storage_limit_bytes,
              playlist_limit, description, features_json, is_popular, sort_order
       FROM pricing_plans
       WHERE active = 1
       ORDER BY sort_order ASC`
    );

    const plans = rows.map(r => {
      let features: string[] = [];
      try {
        features = JSON.parse(r.features_json) as string[];
      } catch {
        features = [];
      }
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        priceMonthlyCents: r.price_monthly_cents,
        currency: r.currency,
        storageLimitBytes: r.storage_limit_bytes,
        playlistLimit: r.playlist_limit,
        description: r.description,
        features,
        isPopular: Boolean(r.is_popular)
      };
    });

    return Response.json(
      { ok: true, source: 'd1', d1Configured: true, plans },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load pricing plans';
    return Response.json({ ok: false, error: msg }, { status: 500 });
  }
}
