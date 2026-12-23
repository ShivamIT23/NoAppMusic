'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Avatar from '@mui/material/Avatar';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CloudUploadRoundedIcon from '@mui/icons-material/CloudUploadRounded';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';

interface UserInfo {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface PlanInfo {
  id: string;
  name: string;
  priceMonthlyCents: number;
  storageLimitBytes: number;
  playlistLimit: number;
}

interface Entitlements {
  plan: PlanInfo;
  subscriptionStatus: string;
  currentPeriodEnd: number | null;
  storageUsedBytes: number;
  playlistCount: number;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function CloudAccountControls({ hidePricingLink = false }: { hidePricingLink?: boolean } = {}) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [entitlements, setEntitlements] = useState<Entitlements | null>(null);
  const [d1Ready, setD1Ready] = useState<boolean>(false);
  const [r2Ready, setR2Ready] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);

  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [toast, setToast] = useState<{ open: boolean; msg: string; severity: 'success' | 'info' | 'error' }>({
    open: false,
    msg: '',
    severity: 'info'
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = (msg: string, severity: 'success' | 'info' | 'error' = 'info') => {
    setToast({ open: true, msg, severity });
  };

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin' });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: UserInfo | null;
        entitlements?: Entitlements | null;
        configured?: { d1?: boolean; r2?: boolean };
      };
      setUser(data.user || null);
      setEntitlements(data.entitlements || null);
      setD1Ready(Boolean(data.configured?.d1));
      setR2Ready(Boolean(data.configured?.r2));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const onOpenAuth = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: 'login' | 'signup' }>).detail;
      setAuthTab(detail?.tab === 'signup' ? 'signup' : 'login');
      setAuthError('');
      setShowPassword(false);
      setAuthOpen(true);
    };
    const onAuthChanged = () => {
      void refreshSession();
    };
    window.addEventListener('noappmusic:open-auth', onOpenAuth);
    window.addEventListener('noappmusic:auth-changed', onAuthChanged);
    return () => {
      window.removeEventListener('noappmusic:open-auth', onOpenAuth);
      window.removeEventListener('noappmusic:auth-changed', onAuthChanged);
    };
  }, [refreshSession]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const endpoint = authTab === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload = authTab === 'signup' ? { name, email, password } : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        user?: UserInfo;
        entitlements?: Entitlements;
      };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Authentication failed');
        return;
      }
      setUser(data.user || null);
      setEntitlements(data.entitlements || null);
      setAuthOpen(false);
      setName('');
      setPassword('');
      setShowPassword(false);
      window.dispatchEvent(new CustomEvent('noappmusic:auth-changed', { detail: { user: data.user || null } }));
      notify(
        authTab === 'signup'
          ? `Account created — welcome, ${data.user?.name}!`
          : `Welcome back, ${data.user?.name}!`,
        'success'
      );
    } catch {
      setAuthError('Could not reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setMenuAnchor(null);
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setEntitlements(null);
    window.dispatchEvent(new CustomEvent('noappmusic:auth-changed', { detail: { user: null } }));
    notify('Logged out — local music continues working offline.', 'info');
  };

  const handleSyncPlaylists = async () => {
    setMenuAnchor(null);
    setBusy(true);
    try {
      const raw = localStorage.getItem('noappmusic_state_v1');
      const parsed = raw ? (JSON.parse(raw) as { playlists?: unknown[] }) : {};
      const playlists = Array.isArray(parsed.playlists) ? parsed.playlists : [];
      const res = await fetch('/api/playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playlists })
      });
      const data = (await res.json()) as { ok?: boolean; synced?: number; skipped?: number; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || 'Could not sync playlists', 'error');
        return;
      }
      const skipMsg = data.skipped ? ` (${data.skipped} skipped — plan limit reached)` : '';
      notify(`Synced ${data.synced ?? 0} playlist(s)${skipMsg}`, 'success');
      void refreshSession();
    } catch {
      notify('Playlist sync failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCloudUploadFile = async (file: File) => {
    setBusy(true);
    try {
      const sha256 = await computeSha256Hex(file);
      const baseTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
      const checkRes = await fetch('/api/cloud/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sha256,
          title: baseTitle,
          artistName: 'Local Artist',
          albumName: 'Cloud Library'
        })
      });
      const checkData = (await checkRes.json()) as {
        ok?: boolean;
        exists?: boolean;
        error?: string;
      };
      if (!checkRes.ok) {
        notify(checkData.error || 'Cloud check failed', 'error');
        return;
      }
      if (checkData.exists) {
        notify(`"${baseTitle}" is already saved — linked to your library!`, 'success');
        void refreshSession();
        return;
      }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', baseTitle);
      formData.append('artistName', 'Local Artist');
      formData.append('albumName', 'Cloud Upload');
      const upRes = await fetch('/api/cloud/upload', { method: 'POST', body: formData });
      const upData = (await upRes.json()) as { ok?: boolean; deduplicated?: boolean; error?: string };
      if (!upRes.ok || !upData.ok) {
        notify(upData.error || 'Cloud upload failed', 'error');
        return;
      }
      notify(
        upData.deduplicated
          ? `"${baseTitle}" linked to your library!`
          : `Saved "${baseTitle}" to your cloud library!`,
        'success'
      );
      void refreshSession();
    } catch {
      notify('Cloud upload failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const usedPct = entitlements
    ? Math.min(100, Math.round((entitlements.storageUsedBytes / Math.max(1, entitlements.plan.storageLimitBytes)) * 100))
    : 0;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.opus,.m4a,.flac,.aac,.webm,.wma"
        hidden
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleCloudUploadFile(file);
        }}
      />

      {!hidePricingLink && (
        <Tooltip title="Plans & Cloud Storage" arrow>
          <Link href="/pricing" className="pill-ghost-btn hide-md" style={{ textDecoration: 'none' }}>
            <WorkspacePremiumRoundedIcon sx={{ fontSize: 16 }} />
            <span>Pricing</span>
          </Link>
        </Tooltip>
      )}

      {loading ? (
        <CircularProgress size={18} sx={{ mx: 0.75 }} />
      ) : user ? (
        <>
          <button
            type="button"
            className="pill-ghost-btn"
            onClick={e => setMenuAnchor(e.currentTarget)}
            aria-label="Account menu"
            style={{ paddingLeft: 6, paddingRight: 12 }}
          >
            <Avatar sx={{ width: 24, height: 24, fontSize: 12, fontWeight: 800, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
              {user.name.charAt(0).toUpperCase()}
            </Avatar>
            <span className="hide-md max-w-[96px] truncate">{user.name}</span>
          </button>

          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
            slotProps={{ paper: { sx: { minWidth: 276, mt: 1, p: 1 } } }}
          >
            <Box sx={{ px: 1.5, py: 1.25 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <Avatar sx={{ width: 34, height: 34, fontSize: 14, fontWeight: 800, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
                    {user.name.charAt(0).toUpperCase()}
                  </Avatar>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" noWrap sx={{ fontWeight: 800 }}>
                      {user.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                      {user.email}
                    </Typography>
                  </Box>
                </Stack>
                <Chip
                  size="small"
                  color="primary"
                  label={entitlements?.plan.name || 'Free'}
                  sx={{ height: 22, fontSize: 11, fontWeight: 800 }}
                />
              </Stack>

              {entitlements && (
                <Box sx={{ mt: 2 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      Cloud Storage
                    </Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>
                      {formatBytes(entitlements.storageUsedBytes)} / {formatBytes(entitlements.plan.storageLimitBytes)}
                    </Typography>
                  </Stack>
                  <LinearProgress variant="determinate" value={usedPct} sx={{ borderRadius: 4, height: 6 }} />
                </Box>
              )}
            </Box>

            <Divider sx={{ my: 1 }} />

            <MenuItem onClick={() => void handleSyncPlaylists()} disabled={busy} sx={{ borderRadius: 2, py: 1.1 }}>
              <ListItemIcon>
                <SyncRoundedIcon fontSize="small" />
              </ListItemIcon>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>Sync Playlists</Typography>
            </MenuItem>

            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                fileInputRef.current?.click();
              }}
              disabled={busy}
              sx={{ borderRadius: 2, py: 1.1 }}
            >
              <ListItemIcon>
                <CloudUploadRoundedIcon fontSize="small" />
              </ListItemIcon>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>Upload Song to Cloud</Typography>
            </MenuItem>

            <MenuItem
              component={Link}
              href="/pricing"
              onClick={() => setMenuAnchor(null)}
              sx={{ borderRadius: 2, py: 1.1 }}
            >
              <ListItemIcon>
                <WorkspacePremiumRoundedIcon fontSize="small" />
              </ListItemIcon>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>Upgrade / Manage Plan</Typography>
            </MenuItem>

            <Divider sx={{ my: 1 }} />

            <MenuItem onClick={() => void handleLogout()} sx={{ borderRadius: 2, py: 1.1, color: 'error.main' }}>
              <ListItemIcon sx={{ color: 'error.main' }}>
                <LogoutRoundedIcon fontSize="small" />
              </ListItemIcon>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>Log out</Typography>
            </MenuItem>
          </Menu>
        </>
      ) : (
        <Button
          variant="contained"
          size="small"
          onClick={() => {
            setAuthTab('login');
            setAuthError('');
            setShowPassword(false);
            setAuthOpen(true);
          }}
          sx={{
            height: 36,
            px: 2.25,
            py: 0,
            borderRadius: '2px',
            fontSize: 12.5,
            fontWeight: 700,
            lineHeight: 1,
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}
        >
          Log in
        </Button>
      )}

      {/* Modern MUI Auth Dialog */}
      <Dialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              maxWidth: 430,
              overflow: 'hidden'
            }
          }
        }}
      >
        <Box sx={{ position: 'relative', px: 3.5, pt: 3.5, pb: 3 }}>
          <IconButton
            aria-label="Close dialog"
            onClick={() => setAuthOpen(false)}
            size="small"
            sx={{
              position: 'absolute',
              top: 14,
              right: 14,
              color: 'text.secondary'
            }}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>

          {/* Brand Header */}
          <Stack spacing={1} sx={{ alignItems: 'center', mb: 2.5, textAlign: 'center' }}>
            <Box
              component="img"
              src="/image/logo.svg"
              alt="NoAppMusic"
              sx={{ width: 42, height: 42, borderRadius: 2.5, boxShadow: 2 }}
            />
            <Typography variant="h5" sx={{ fontWeight: 900, letterSpacing: '-0.02em' }}>
              {authTab === 'signup' ? 'Create your account' : 'Welcome back'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 300 }}>
              {authTab === 'signup'
                ? 'Sync your playlists and upload songs to listen anywhere.'
                : 'Log in to sync playlists and access your cloud library.'}
            </Typography>
          </Stack>

          {/* Segmented Switcher */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 0.5,
              p: 0.5,
              mb: 2.5,
              borderRadius: 999,
              bgcolor: theme => (theme.palette.mode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)')
            }}
          >
            {(['login', 'signup'] as const).map(tab => {
              const active = authTab === tab;
              return (
                <Button
                  key={tab}
                  onClick={() => {
                    setAuthTab(tab);
                    setAuthError('');
                  }}
                  variant={active ? 'contained' : 'text'}
                  color={active ? 'primary' : 'inherit'}
                  sx={{
                    py: 0.9,
                    borderRadius: 999,
                    fontSize: 13.5,
                    fontWeight: 800,
                    color: active ? 'primary.contrastText' : 'text.secondary'
                  }}
                >
                  {tab === 'login' ? 'Log in' : 'Sign up'}
                </Button>
              );
            })}
          </Box>

          {/* Alerts */}
          {(!d1Ready || authError) && (
            <Stack spacing={1.25} sx={{ mb: 2 }}>
              {!d1Ready && (
                <Alert severity="warning" sx={{ fontSize: 12.5 }}>
                  Accounts are temporarily unavailable. You can keep playing local music offline.
                </Alert>
              )}
              {authError && (
                <Alert severity="error" sx={{ fontSize: 12.5 }}>
                  {authError}
                </Alert>
              )}
            </Stack>
          )}

          {/* Form */}
          <Box component="form" onSubmit={e => void handleAuthSubmit(e)}>
            <Stack spacing={2}>
              {authTab === 'signup' && (
                <TextField
                  label="Display Name"
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                  fullWidth
                  autoComplete="name"
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonOutlineRoundedIcon fontSize="small" color="action" />
                        </InputAdornment>
                      )
                    }
                  }}
                />
              )}
              <TextField
                label="Email address"
                placeholder="you@example.com"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                fullWidth
                autoComplete="email"
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <EmailOutlinedIcon fontSize="small" color="action" />
                      </InputAdornment>
                    )
                  }
                }}
              />
              <TextField
                label="Password"
                placeholder="••••••••"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                fullWidth
                autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                helperText={authTab === 'signup' ? 'Must be at least 6 characters' : undefined}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlinedIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword(s => !s)}
                          edge="end"
                          size="small"
                        >
                          {showPassword ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
                        </IconButton>
                      </InputAdornment>
                    )
                  }
                }}
              />

              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={busy || !d1Ready}
                sx={{ mt: 0.5, py: 1.35, fontSize: 15, fontWeight: 800 }}
              >
                {busy ? (
                  <CircularProgress size={22} color="inherit" />
                ) : authTab === 'signup' ? (
                  'Create Account'
                ) : (
                  'Log in'
                )}
              </Button>
            </Stack>
          </Box>

          <Divider sx={{ my: 2.25 }} />

          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', lineHeight: 1.5 }}>
            Local folder playback works 100% free &amp; offline with no account required.
          </Typography>
        </Box>
      </Dialog>

      <Snackbar
        open={toast.open}
        autoHideDuration={4200}
        onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={toast.severity}
          variant="filled"
          onClose={() => setToast(t => ({ ...t, open: false }))}
          sx={{ fontWeight: 600 }}
        >
          {toast.msg}
        </Alert>
      </Snackbar>
    </>
  );
}
