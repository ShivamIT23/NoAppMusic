'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import CloudAccountControls from '@/components/CloudAccountControls';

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

interface SessionUser {
  id: string;
  name: string;
  email: string;
}

interface SessionEntitlements {
  plan: PricingPlan;
  storageUsedBytes: number;
  playlistCount: number;
  currentPeriodEnd: number | null;
}

interface SessionData {
  user: SessionUser | null;
  entitlements: SessionEntitlements | null;
}

function formatPrice(cents: number, currency: string): string {
  const cur = (currency || 'USD').toUpperCase();
  const symbol = cur === 'INR' ? '₹ ' : cur === 'EUR' ? '€ ' : cur === 'GBP' ? '£ ' : cur === 'USD' ? '$ ' : `${cur} `;
  if (cents === 0) return `${symbol}0`;
  const amount = (cents / 100).toFixed(2).replace(/\.00$/, '');
  return `${symbol}${amount}`;
}

function getSongLimitLabel(plan: PricingPlan): string {
  const id = (plan.id || plan.slug || '').toLowerCase();
  if (id === 'pro') return '200 songs upload';
  if (id === 'plus') return '100 songs upload';
  return '20 songs upload';
}

function formatFeatureText(raw: string): string {
  const cleaned = raw
    .replace(/\s+in\s+Cloudflare\s+D1/gi, ' in the cloud')
    .replace(/\s+in\s+D1/gi, ' in the cloud')
    .replace(/Cloudflare\s+R2/gi, 'cloud')
    .replace(/Cloudflare\s+D1/gi, 'cloud')
    .replace(/deduplicated\s+R2\s+cloud\s+music\s+storage/gi, 'cloud song uploads')
    .replace(/deduplicated\s+R2\s+cloud\s+storage/gi, 'cloud song uploads')
    .replace(/from\s+R2/gi, 'from the cloud')
    .replace(/Priority\s+R2\s+streaming/gi, 'Priority cloud streaming')
    .replace(/100\s*MB\s+cloud\s+song\s+uploads/gi, 'Up to 20 songs upload')
    .replace(/10\s*GB\s+cloud\s+song\s+uploads/gi, '100 songs upload')
    .replace(/100\s*GB\s+cloud\s+song\s+uploads/gi, '200 songs upload')
    .replace(/Smart\s+SHA-256\s+dedup\s*\(shared\s+files\s+save\s+quota\)/gi, 'No duplicate uploads needed');
  return cleaned.replace(/\s{2,}/g, ' ').trim();
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${Math.round(bytes / 1024 ** 3)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

export default function PricingClient({
  initialPlans,
  d1Configured,
  initialUser = null,
  initialEntitlements = null
}: {
  initialPlans: PricingPlan[];
  initialSource?: 'd1' | 'default';
  d1Configured: boolean;
  initialUser?: SessionUser | null;
  initialEntitlements?: SessionEntitlements | null;
}) {
  const [plans, setPlans] = useState<PricingPlan[]>(initialPlans);
  const [session, setSession] = useState<SessionData>({
    user: initialUser,
    entitlements: initialEntitlements
  });
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [isLight, setIsLight] = useState<boolean>(false);
  const [toast, setToast] = useState<{ open: boolean; msg: string; severity: 'success' | 'error' | 'info' }>({
    open: false,
    msg: '',
    severity: 'info'
  });

  useEffect(() => {
    setIsLight(document.documentElement.getAttribute('data-theme') === 'light');
  }, []);

  const toggleTheme = () => {
    const nextLight = !isLight;
    setIsLight(nextLight);
    if (nextLight) document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    try {
      const raw = localStorage.getItem('noappmusic_state_v1');
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      parsed.theme = nextLight ? 'light' : 'dark';
      localStorage.setItem('noappmusic_state_v1', JSON.stringify(parsed));
    } catch { }
  };

  const refresh = useCallback(async () => {
    try {
      const [meRes, prRes] = await Promise.all([
        fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin' }),
        fetch('/api/pricing', { cache: 'no-store' })
      ]);
      const meData = (await meRes.json()) as SessionData;
      if (meRes.ok) {
        setSession({ user: meData.user || null, entitlements: meData.entitlements || null });
      }
      const prData = (await prRes.json()) as { ok?: boolean; plans?: PricingPlan[] };
      if (prData.ok && Array.isArray(prData.plans)) setPlans(prData.plans);
    } catch {
      // Keep current session/plans state
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Keep /pricing live-synced whenever the user logs in, signs up, or logs out in the header modal
  useEffect(() => {
    const onAuthChanged = () => {
      void refresh();
    };
    window.addEventListener('noappmusic:auth-changed', onAuthChanged);
    return () => window.removeEventListener('noappmusic:auth-changed', onAuthChanged);
  }, [refresh]);

  const openLoginModal = () => {
    window.dispatchEvent(new CustomEvent('noappmusic:open-auth', { detail: { tab: 'login' } }));
  };

  const handleSubscribe = async (plan: PricingPlan) => {
    // Check live session if client state is empty (prevents stale state race)
    let activeUser = session.user;
    if (!activeUser) {
      try {
        const meRes = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin' });
        const meData = (await meRes.json()) as SessionData;
        if (meRes.ok && meData.user) {
          activeUser = meData.user;
          setSession({ user: meData.user, entitlements: meData.entitlements || null });
        }
      } catch { }
    }

    if (!activeUser) {
      openLoginModal();
      return;
    }

    setLoadingPlan(plan.id);
    try {
      const res = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.id })
      });
      if (res.status === 401) {
        openLoginModal();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string; payment?: { planName: string } };
      if (!res.ok || !data.ok) {
        setToast({ open: true, msg: data.error || 'Could not activate plan', severity: 'error' });
        return;
      }
      setToast({
        open: true,
        msg: `${data.payment?.planName || plan.name} plan activated!`,
        severity: 'success'
      });
      await refresh();
      window.dispatchEvent(new CustomEvent('noappmusic:auth-changed'));
    } catch {
      setToast({ open: true, msg: 'Checkout request failed', severity: 'error' });
    } finally {
      setLoadingPlan(null);
    }
  };

  const activePlanId = session.entitlements?.plan.id || null;
  const usedBytes = session.entitlements?.storageUsedBytes || 0;
  const limitBytes = session.entitlements?.plan.storageLimitBytes || 1;
  const usedPct = Math.min(100, Math.round((usedBytes / Math.max(1, limitBytes)) * 100));

  return (
    <Box
      sx={{
        height: '100vh',
        width: '100%',
        overflowY: 'auto',
        bgcolor: 'background.default',
        color: 'text.primary'
      }}
    >
      {/* Persistent Top Header matching main app */}
      <header
        className="topbar select-none"
        role="banner"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          display: 'flex',
          justifyContent: 'space-between'
        }}
      >
        <div className="topbar-left flex items-center gap-3">
          <Link href="/" className="brand-btn" aria-label="NoAppMusic Home" style={{ textDecoration: 'none' }}>
            <img src="/image/logo.svg" alt="NoAppMusic" className="brand-logo" />
            <span className="brand-name">NoAppMusic</span>
          </Link>
        </div>

        <div className="topbar-right flex items-center gap-2">
          <Button
            component={Link}
            href="/"
            variant="outlined"
            color="inherit"
            size="small"
            startIcon={<ArrowBackRoundedIcon fontSize="small" />}
            sx={{ height: 36, borderColor: 'divider', borderRadius: '2px', px: 2, py: 0, fontSize: 12.5, lineHeight: 1 }}
          >
            Back to Player
          </Button>
          <Tooltip title={isLight ? 'Switch to dark theme' : 'Switch to light theme'}>
            <IconButton
              onClick={toggleTheme}
              color="inherit"
              size="small"
              sx={{ width: 36, height: 36, borderRadius: '2px', border: 1, borderColor: 'divider' }}
            >
              {isLight ? <DarkModeRoundedIcon fontSize="small" /> : <LightModeRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <CloudAccountControls hidePricingLink />
        </div>
      </header>

      <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
        {/* Hero */}
        <Stack spacing={1.75} sx={{ alignItems: 'center', textAlign: 'center', mb: 6 }}>
          <Typography variant="h3" sx={{ fontWeight: 900, letterSpacing: '-0.03em', fontSize: { xs: 32, md: 48 } }}>
            Simple Monthly Pricing
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 600, lineHeight: 1.6 }}>
            Playing local folders offline on <strong>noappmusic.online</strong> is free forever. Upgrade when you want
            to sync playlists across devices and upload songs to your library.
          </Typography>
        </Stack>

        {session.user && session.entitlements && (
          <Card sx={{ mb: 4, border: '1px solid', borderColor: 'primary.main' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2.5}
                sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Box>
                  <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 800 }}>
                    Active Plan
                  </Typography>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mt: 0.5 }}>
                    <Typography variant="h6" sx={{ fontWeight: 900 }}>
                      {session.entitlements.plan.name}
                    </Typography>
                    <Chip size="small" color="primary" label={session.user.email} />
                  </Stack>
                  {session.entitlements.currentPeriodEnd && (
                    <Typography variant="caption" color="text.secondary">
                      Current period ends {new Date(session.entitlements.currentPeriodEnd).toLocaleDateString()}
                    </Typography>
                  )}
                </Box>

                <Box sx={{ width: '100%', maxWidth: 300 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                      Cloud Uploads Used
                    </Typography>
                    <Typography variant="caption" sx={{ fontWeight: 800 }}>
                      {formatBytes(usedBytes)} / {formatBytes(limitBytes)}
                    </Typography>
                  </Stack>
                  <LinearProgress variant="determinate" value={usedPct} sx={{ height: 8, borderRadius: 4 }} />
                </Box>
              </Stack>
            </CardContent>
          </Card>
        )}

        {/* 3 Plan Cards */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
            gap: 3,
            alignItems: 'stretch'
          }}
        >
          {plans.map(plan => {
            const isActive = activePlanId === plan.id;
            return (
              <Card
                key={plan.id}
                elevation={plan.isPopular ? 8 : 1}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  border: plan.isPopular ? '2px solid' : '1px solid',
                  borderColor: plan.isPopular ? 'primary.main' : 'divider',
                  transition: 'transform 180ms ease, box-shadow 180ms ease',
                  '&:hover': {
                    transform: 'translateY(-4px)'
                  }
                }}
              >
                <CardContent sx={{ display: 'flex', flexDirection: 'column', flex: 1, p: 3.5 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                    <Typography variant="h5" sx={{ fontWeight: 900 }}>
                      {plan.name}
                    </Typography>
                    {plan.isPopular && <Chip size="small" color="primary" label="Most Popular" />}
                    {isActive && !plan.isPopular && (
                      <Chip size="small" label="Current Plan" variant="outlined" color="primary" />
                    )}
                  </Stack>

                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'baseline', mb: 1.5 }}>
                    <Typography variant="h3" sx={{ fontWeight: 900, letterSpacing: '-0.03em' }}>
                      {formatPrice(plan.priceMonthlyCents, plan.currency)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                      / month
                    </Typography>
                  </Stack>

                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, minHeight: 42 }}>
                    {plan.description}
                  </Typography>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      px: 1.75,
                      py: 1.1,
                      mb: 2.5,
                      borderRadius: 2.5,
                      bgcolor: 'var(--accent-soft)'
                    }}
                  >
                    <LibraryMusicRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="caption" sx={{ fontWeight: 800 }}>
                      {getSongLimitLabel(plan)} •{' '}
                      {plan.playlistLimit < 0 ? 'Unlimited' : plan.playlistLimit} Playlists
                    </Typography>
                  </Box>

                  <Divider sx={{ mb: 2.5 }} />

                  <Stack spacing={1.5} sx={{ flex: 1, mb: 3.5 }}>
                    {plan.features.map(feat => (
                      <Stack key={feat} direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
                        <CheckCircleRoundedIcon color="primary" sx={{ fontSize: 19, mt: '1px', flexShrink: 0 }} />
                        <Typography variant="body2">{formatFeatureText(feat)}</Typography>
                      </Stack>
                    ))}
                  </Stack>

                  <Button
                    variant={plan.isPopular || isActive ? 'contained' : 'outlined'}
                    fullWidth
                    size="large"
                    disabled={isActive || loadingPlan === plan.id || !d1Configured}
                    onClick={() => void handleSubscribe(plan)}
                    sx={{ py: 1.35 }}
                  >
                    {loadingPlan === plan.id ? (
                      <CircularProgress size={20} color="inherit" />
                    ) : isActive ? (
                      'Current Plan'
                    ) : plan.priceMonthlyCents === 0 ? (
                      'Select Free'
                    ) : (
                      `Subscribe — ${formatPrice(plan.priceMonthlyCents, plan.currency)}/mo`
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </Box>

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', textAlign: 'center', mt: 5, lineHeight: 1.6 }}
        >
          Cancel anytime. Local offline playback always stays free.
        </Typography>
      </Container>

      <Snackbar
        open={toast.open}
        autoHideDuration={4500}
        onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={toast.severity} variant="filled" onClose={() => setToast(t => ({ ...t, open: false }))}>
          {toast.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
}
