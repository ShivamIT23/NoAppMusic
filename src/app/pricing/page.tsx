import type { Metadata } from 'next';
import PricingClient from '@/components/PricingClient';
import { getSessionUser, getUserEntitlements, type AuthUser, type UserEntitlements } from '@/lib/server/auth';
import { d1All, DEFAULT_PRICING_PLANS, ensureD1Schema, isD1Configured } from '@/lib/server/d1';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pricing — NoAppMusic',
  description:
    'Monthly plans for NoAppMusic. Local offline playback is free forever; upgrade for cross-device playlist sync and cloud song uploads.',
  alternates: { canonical: '/pricing' }
};

export default async function PricingPage() {
  const configured = isD1Configured();
  let source: 'd1' | 'default' = 'default';
  let initialUser: AuthUser | null = null;
  let initialEntitlements: UserEntitlements | null = null;
  let plans = DEFAULT_PRICING_PLANS.map(p => ({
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
  }));

  if (configured) {
    try {
      await ensureD1Schema();
      const [rows, user] = await Promise.all([
        d1All<{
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
        }>(
          `SELECT id, name, slug, price_monthly_cents, currency, storage_limit_bytes,
                  playlist_limit, description, features_json, is_popular
           FROM pricing_plans
           WHERE active = 1
           ORDER BY sort_order ASC`
        ),
        getSessionUser()
      ]);

      if (rows.length > 0) {
        source = 'd1';
        plans = rows.map(r => {
          let features: string[] = [];
          try { features = JSON.parse(r.features_json) as string[]; } catch {}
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
      }

      if (user) {
        initialUser = user;
        initialEntitlements = await getUserEntitlements(user.id);
      }
    } catch {
      // Fallback gracefully if database is unreachable
    }
  }

  return (
    <PricingClient
      initialPlans={plans}
      initialSource={source}
      d1Configured={configured}
      initialUser={initialUser}
      initialEntitlements={initialEntitlements}
    />
  );
}
