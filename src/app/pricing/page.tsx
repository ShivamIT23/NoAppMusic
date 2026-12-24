import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import PricingClient from '@/components/PricingClient';
import { getGoBackendUrl } from '@/lib/server/goProxy';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pricing — NoAppMusic',
  description:
    'Monthly plans for NoAppMusic. Local offline playback is free forever; upgrade for cross-device playlist sync and cloud song uploads.',
  alternates: { canonical: '/pricing' }
};

interface PricingPlan {
  id: string;
  name: string;
  slug: string;
  priceMonthlyCents: number;
  currency: string;
  storageLimitBytes: number;
  playlistLimit: number;
  description: string;
  features: string[];
  isPopular: boolean;
}

const FALLBACK_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    slug: 'free',
    priceMonthlyCents: 0,
    currency: 'USD',
    storageLimitBytes: 104857600,
    playlistLimit: 5,
    description: 'Play local folders offline forever with starter cloud sync.',
    features: [
      'Unlimited local offline playback',
      'Up to 5 synced playlists',
      'Up to 20 songs upload',
      '5-band EQ, visualizer & synced lyrics',
      'Black & white + 6 accent themes'
    ],
    isPopular: false
  },
  {
    id: 'plus',
    name: 'Plus',
    slug: 'plus',
    priceMonthlyCents: 499,
    currency: 'USD',
    storageLimitBytes: 10737418240,
    playlistLimit: -1,
    description: 'Sync unlimited playlists and back up your favorite songs across devices.',
    features: [
      'Everything in Free',
      'Unlimited synced playlists',
      '100 songs upload',
      'Cross-device streaming',
      'JSON & M3U playlist export'
    ],
    isPopular: true
  },
  {
    id: 'pro',
    name: 'Pro',
    slug: 'pro',
    priceMonthlyCents: 999,
    currency: 'USD',
    storageLimitBytes: 107374182400,
    playlistLimit: -1,
    description: 'Built for large lossless FLAC/WAV libraries and power listeners.',
    features: [
      'Everything in Plus',
      '200 songs upload',
      'Lossless FLAC & WAV backup',
      'Unlimited synced playlists & export',
      'Priority streaming & early features'
    ],
    isPopular: false
  }
];

export default async function PricingPage() {
  const goUrl = getGoBackendUrl();
  let source: 'd1' | 'default' = 'default';
  let d1Configured = false;
  let plans: PricingPlan[] = FALLBACK_PLANS;
  let initialUser = null;
  let initialEntitlements = null;

  try {
    const cookieStore = await cookies();
    const cookieHeader = cookieStore.toString();
    const [pricingRes, meRes] = await Promise.all([
      fetch(`${goUrl}/api/pricing`, { cache: 'no-store' }),
      fetch(`${goUrl}/api/auth/me`, {
        headers: cookieHeader ? { cookie: cookieHeader } : undefined,
        cache: 'no-store'
      })
    ]);

    if (pricingRes.ok) {
      const data = (await pricingRes.json()) as { ok?: boolean; plans?: PricingPlan[] };
      if (data.ok && Array.isArray(data.plans) && data.plans.length > 0) {
        plans = data.plans;
        source = 'd1';
      }
    }
    if (meRes.ok) {
      const me = (await meRes.json()) as {
        ok?: boolean;
        d1Configured?: boolean;
        user?: typeof initialUser;
        entitlements?: typeof initialEntitlements;
      };
      d1Configured = Boolean(me.d1Configured);
      initialUser = me.user ?? null;
      initialEntitlements = me.entitlements ?? null;
    }
  } catch {
    // Fallback gracefully if Go backend is unreachable during SSR
  }

  return (
    <PricingClient
      initialPlans={plans}
      initialSource={source}
      d1Configured={d1Configured}
      initialUser={initialUser}
      initialEntitlements={initialEntitlements}
    />
  );
}
