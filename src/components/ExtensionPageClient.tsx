'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import ExtensionRoundedIcon from '@mui/icons-material/ExtensionRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloudAccountControls from '@/components/CloudAccountControls';
import { ThemeToggle } from '@/components/ThemeToggle';

const STORAGE_KEY = 'noappmusic_state_v1';

interface ExtPrefs {
  extPromptEnabled: boolean;
  extPromptDismissed: boolean;
  miniTabEnabled: boolean;
  alwaysOnTopEnabled: boolean;
  extSyncEnabled: boolean;
}

const DEFAULT_PREFS: ExtPrefs = {
  extPromptEnabled: true,
  extPromptDismissed: false,
  miniTabEnabled: true,
  alwaysOnTopEnabled: true,
  extSyncEnabled: true
};

const FEATURES = [
  {
    idx: '01',
    title: 'Control from any tab',
    desc: 'Play, pause, skip next/previous, shuffle, repeat, like, and scrub playback without switching back to your music tab.'
  },
  {
    idx: '02',
    title: '300% Volume Amplifier',
    desc: 'Boost quiet tracks up to 200% or 300% directly from the extension popup with built-in soft limiting to reduce clipping.'
  },
  {
    idx: '03',
    title: 'Always-on-Top Mini Window',
    desc: 'When installed, a compact Mini Deck tab appears on the window edge with Document Picture-in-Picture pinning above other apps.'
  },
  {
    idx: '04',
    title: 'Minimal Settings & Theme Sync',
    desc: 'Toggle dark/light mode, switch amplifier presets, jump back to your active player tab, or disable any prompt inside Settings.'
  }
];

const STEPS = [
  { num: '01', title: 'Download & Unzip', body: 'Click Download Extension (.zip) above and extract the folder somewhere safe (keep it there so Chrome can load it).' },
  { num: '02', title: 'Open Extensions Page', body: 'Go to chrome://extensions (or edge://extensions / brave://extensions) and enable Developer mode in the top corner.' },
  { num: '03', title: 'Load Unpacked', body: 'Click Load unpacked, select the extracted folder, and pin NoAppMusic to your toolbar. It connects automatically — no login required.' }
];

const PERMISSIONS = [
  { name: 'tabs', desc: 'Finds your open NoAppMusic tab to route play, next, previous, and focus commands.' },
  { name: 'scripting', desc: 'Connects automatically to already-open NoAppMusic tabs after installing or reloading without forcing a refresh.' },
  { name: 'storage', desc: 'Caches the last played track info locally so the popup opens instantaneously.' }
];

export default function ExtensionPageClient() {
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ExtPrefs>(DEFAULT_PREFS);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const v = document.documentElement.dataset.noappmusicExt;
    if (v) setExtVersion(v);

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ExtPrefs>;
        setPrefs({
          extPromptEnabled: parsed.extPromptEnabled !== false,
          extPromptDismissed: Boolean(parsed.extPromptDismissed),
          miniTabEnabled: parsed.miniTabEnabled !== false,
          alwaysOnTopEnabled: parsed.alwaysOnTopEnabled !== false,
          extSyncEnabled: parsed.extSyncEnabled !== false
        });
      }
    } catch {
      // Ignore restricted storage
    }

    const onMsg = (e: MessageEvent) => {
      if (e.source !== window || !e.data) return;
      if (e.data.source === 'noappmusic-ext' && e.data.type === 'EXT_PRESENT') {
        setExtVersion(e.data.version || '1.1.0');
      }
    };
    window.addEventListener('message', onMsg);
    window.postMessage({ source: 'noappmusic-app', type: 'PING_EXT' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const updatePref = (key: keyof ExtPrefs) => {
    setPrefs(prev => {
      const nextVal = !prev[key];
      const next: ExtPrefs = {
        ...prev,
        [key]: nextVal,
        ...(key === 'extPromptEnabled' && nextVal ? { extPromptDismissed: false } : {})
      };
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        parsed[key] = nextVal;
        if (key === 'extPromptEnabled' && nextVal) parsed.extPromptDismissed = false;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      } catch {
        // Ignore restricted storage
      }
      window.dispatchEvent(new CustomEvent('noappmusic:prefs-changed'));
      return next;
    });
  };

  return (
    <Box
      data-os-scroll
      sx={{
        height: '100vh',
        width: '100%',
        overflowY: 'auto',
        bgcolor: 'background.default',
        color: 'text.primary'
      }}
    >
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
          <ThemeToggle
            className="icon-btn"
            style={{
              border: '1px solid var(--rule-strong)',
              borderRadius: '2px'
            }}
          />
          <CloudAccountControls hidePricingLink />
        </div>
      </header>

      <Container maxWidth="lg" sx={{ py: { xs: 5, md: 7 }, px: { xs: 2.5, md: 4 } }}>
        {/* Editorial Hero */}
        <Box sx={{ borderBottom: '1px solid var(--rule-strong)', pb: 5, mb: 5 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 2 }}>
            <ExtensionRoundedIcon sx={{ fontSize: 17, color: 'var(--accent)' }} />
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.9px',
                textTransform: 'uppercase',
                color: extVersion ? 'var(--accent)' : 'var(--text-secondary)'
              }}
            >
              {extVersion ? `Installed · v${extVersion}` : 'Chrome · Edge · Brave (Manifest V3)'}
            </span>
          </Stack>

          <Typography
            variant="h1"
            sx={{
              fontFamily: 'var(--font-display)',
              fontSize: { xs: 42, md: 68 },
              fontWeight: 400,
              lineHeight: 0.98,
              letterSpacing: '-1.4px',
              mb: 2
            }}
          >
            NoAppMusic <em style={{ fontStyle: 'italic', color: 'var(--accent)' }}>Extension.</em>
          </Typography>

          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 620, lineHeight: 1.6, mb: 3.5 }}>
            Keep playback within reach from any browser tab. Skip tracks, toggle shuffle &amp; repeat, adjust the 300%
            volume amplifier, and pin an always-on-top mini player — completely local with zero tracking.
          </Typography>

          <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', gap: 1.5 }}>
            <a
              href="/noappmusic-extension.zip"
              download="noappmusic-extension.zip"
              className="btn-primary"
              style={{ textDecoration: 'none', gap: 8 }}
            >
              <DownloadRoundedIcon sx={{ fontSize: 18 }} />
              <span>Download Extension (.zip)</span>
            </a>
            <Link href="/" className="btn-secondary" style={{ textDecoration: 'none' }}>
              Open Player
            </Link>
            {extVersion && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0 14px',
                  height: 42,
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5
                }}
              >
                <CheckCircleRoundedIcon sx={{ fontSize: 16 }} />
                Connected to this browser
              </span>
            )}
          </Stack>
        </Box>

        {/* Features Grid */}
        <Box sx={{ mb: 6 }}>
          <Typography
            variant="overline"
            sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', letterSpacing: '0.9px', display: 'block', mb: 2 }}
          >
            Capabilities
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
              borderTop: '1px solid var(--rule)',
              borderLeft: '1px solid var(--rule)'
            }}
          >
            {FEATURES.map(f => (
              <Box
                key={f.idx}
                sx={{
                  p: 3,
                  borderRight: '1px solid var(--rule)',
                  borderBottom: '1px solid var(--rule)'
                }}
              >
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--accent)', marginBottom: 8 }}>
                  {f.idx}
                </div>
                <Typography variant="h6" sx={{ fontWeight: 700, fontSize: 17, mb: 0.75 }}>
                  {f.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55 }}>
                  {f.desc}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {/* Install Steps */}
        <Box sx={{ mb: 6 }}>
          <Typography
            variant="overline"
            sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', letterSpacing: '0.9px', display: 'block', mb: 2 }}
          >
            How to Install (30 seconds)
          </Typography>
          <Box sx={{ borderTop: '1px solid var(--rule-strong)' }}>
            {STEPS.map(s => (
              <Box
                key={s.num}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '72px 1fr' },
                  gap: { xs: 1, sm: 2 },
                  py: 2.5,
                  borderBottom: '1px solid var(--rule)',
                  alignItems: 'baseline'
                }}
              >
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 32, color: 'var(--accent)', lineHeight: 1 }}>
                  {s.num}
                </span>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                    {s.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55 }}>
                    {s.body}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        {/* Quick Toggles (Synced with Player Settings) */}
        {mounted && (
          <Box sx={{ mb: 6 }}>
            <Typography
              variant="overline"
              sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', letterSpacing: '0.9px', display: 'block', mb: 2 }}
            >
              Preferences
            </Typography>
            <div className="settings-group">
              <div className="settings-row">
                <div>
                  <h4>Show Extension Download Prompt</h4>
                  <p>Ask to download the extension when it isn&apos;t installed (closing shows a draggable border icon).</p>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${prefs.extPromptEnabled ? 'on' : ''}`}
                  onClick={() => updatePref('extPromptEnabled')}
                  aria-label="Toggle extension download prompt"
                />
              </div>
              <div className="settings-row">
                <div>
                  <h4>Floating Mini Tab</h4>
                  <p>Display a compact edge tab on the player window when the extension is installed.</p>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${prefs.miniTabEnabled ? 'on' : ''}`}
                  onClick={() => updatePref('miniTabEnabled')}
                  aria-label="Toggle floating mini tab"
                />
              </div>
              <div className="settings-row">
                <div>
                  <h4>Always-on-Top Mini Window (PiP)</h4>
                  <p>Allow pinning the mini player above all other apps using Document Picture-in-Picture.</p>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${prefs.alwaysOnTopEnabled ? 'on' : ''}`}
                  onClick={() => updatePref('alwaysOnTopEnabled')}
                  aria-label="Toggle always-on-top mini window"
                />
              </div>
              <div className="settings-row">
                <div>
                  <h4>Sync Playback to Extension</h4>
                  <p>Let the extension popup read current track info and control playback.</p>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${prefs.extSyncEnabled ? 'on' : ''}`}
                  onClick={() => updatePref('extSyncEnabled')}
                  aria-label="Toggle extension playback sync"
                />
              </div>
            </div>
          </Box>
        )}

        {/* Permissions & Privacy */}
        <Box sx={{ borderTop: '1px solid var(--rule-strong)', pt: 4, pb: 2 }}>
          <Typography
            variant="overline"
            sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', letterSpacing: '0.9px', display: 'block', mb: 2 }}
          >
            Permissions &amp; Privacy
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2.5 }}>
            {PERMISSIONS.map(p => (
              <Box key={p.name} sx={{ border: '1px solid var(--rule)', p: 2.25 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginBottom: 6 }}>
                  {p.name}
                </div>
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12.5, lineHeight: 1.5 }}>
                  {p.desc}
                </Typography>
              </Box>
            ))}
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 3 }}>
            Zero analytics, zero remote servers, zero data collection. The extension only interacts with your NoAppMusic tabs.
          </Typography>
        </Box>
      </Container>
    </Box>
  );
}
