'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import SkipPreviousRoundedIcon from '@mui/icons-material/SkipPreviousRounded';
import SkipNextRoundedIcon from '@mui/icons-material/SkipNextRounded';
import PushPinRoundedIcon from '@mui/icons-material/PushPinRounded';
import ShuffleRoundedIcon from '@mui/icons-material/ShuffleRounded';
import RepeatRoundedIcon from '@mui/icons-material/RepeatRounded';
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';

interface BridgeState {
  title: string;
  artist: string;
  cover: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: string;
  liked: boolean;
  muted: boolean;
  volume: number;
  volumeBoost: number;
  theme: 'light' | 'dark';
  extPromptEnabled: boolean;
  extPromptDismissed: boolean;
  miniTabEnabled: boolean;
  alwaysOnTopEnabled: boolean;
  extSyncEnabled: boolean;
}

declare global {
  interface Window {
    __NOAPPMUSIC_BRIDGE__?: {
      getState: () => BridgeState;
      exec: (command: string, value?: unknown) => BridgeState;
    };
    documentPictureInPicture?: {
      requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
    };
  }
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export default function ExtensionControls() {
  const [extInstalled, setExtInstalled] = useState(false);
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [bridge, setBridge] = useState<BridgeState | null>(null);
  const [miniOpen, setMiniOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [sessionDismissed, setSessionDismissed] = useState(false);
  const [pipActive, setPipActive] = useState(false);

  const pipWinRef = useRef<Window | null>(null);

  const readBridge = useCallback(() => {
    const b = window.__NOAPPMUSIC_BRIDGE__;
    if (b) setBridge(b.getState());
  }, []);

  const exec = useCallback((command: string, value?: unknown) => {
    const b = window.__NOAPPMUSIC_BRIDGE__;
    if (!b) return;
    setBridge(b.exec(command, value));
  }, []);

  // Detect installed browser extension via dataset + postMessage handshake
  useEffect(() => {
    setMounted(true);
    const checkDataset = () => {
      const v = document.documentElement.dataset.noappmusicExt;
      if (v) {
        setExtInstalled(true);
        setExtVersion(v);
      }
    };
    checkDataset();

    const onMsg = (e: MessageEvent) => {
      if (e.source !== window || !e.data) return;
      if (e.data.source === 'noappmusic-ext' && e.data.type === 'EXT_PRESENT') {
        setExtInstalled(true);
        setExtVersion(e.data.version || '1.0.0');
      }
    };
    const onPrefs = () => readBridge();
    const onOpenMini = () => {
      setMiniOpen(true);
      readBridge();
    };

    window.addEventListener('message', onMsg);
    window.addEventListener('noappmusic:prefs-changed', onPrefs);
    window.addEventListener('noappmusic:open-mini-tab', onOpenMini);
    window.postMessage({ source: 'noappmusic-app', type: 'PING_EXT' }, '*');

    const poll = setInterval(readBridge, 750);
    const recheck = setTimeout(checkDataset, 800);

    return () => {
      window.removeEventListener('message', onMsg);
      window.removeEventListener('noappmusic:prefs-changed', onPrefs);
      window.removeEventListener('noappmusic:open-mini-tab', onOpenMini);
      clearInterval(poll);
      clearTimeout(recheck);
    };
  }, [readBridge]);

  // Sync live state into Always-on-Top Document Picture-in-Picture window
  useEffect(() => {
    const pw = pipWinRef.current;
    if (!pw || pw.closed || !bridge) return;
    const d = pw.document;
    const isLight = bridge.theme === 'light';
    d.body.style.background = isLight ? '#f5f4f0' : '#0c0c0c';
    d.body.style.color = isLight ? '#111111' : '#f2f1ed';
    d.documentElement.style.setProperty('--pip-accent', isLight ? '#e84118' : '#ff7a59');
    d.documentElement.style.setProperty('--pip-rule', isLight ? 'rgba(17,17,17,0.16)' : 'rgba(242,241,237,0.16)');
    d.documentElement.style.setProperty('--pip-muted', isLight ? '#5e5c56' : '#98958d');

    const img = d.getElementById('pipCover') as HTMLImageElement | null;
    if (img && bridge.cover) img.src = bridge.cover;
    const t = d.getElementById('pipTitle');
    if (t) t.textContent = bridge.title;
    const a = d.getElementById('pipArtist');
    if (a) a.textContent = bridge.artist;
    const pp = d.getElementById('pipPlayBtn');
    if (pp) pp.textContent = bridge.isPlaying ? '❚❚' : '▶';
    const bTag = d.getElementById('pipBoostVal');
    if (bTag) bTag.textContent = `${Math.round(bridge.volumeBoost * 100)}%`;
    const fill = d.getElementById('pipFill') as HTMLElement | null;
    if (fill) {
      const pct = bridge.duration > 0 ? Math.min(100, (bridge.currentTime / bridge.duration) * 100) : 0;
      fill.style.width = `${pct}%`;
    }
    const cur = d.getElementById('pipCur');
    if (cur) cur.textContent = fmtTime(bridge.currentTime);
    const dur = d.getElementById('pipDur');
    if (dur) dur.textContent = fmtTime(bridge.duration);
  }, [bridge]);

  const openAlwaysOnTopPiP = async () => {
    if (pipWinRef.current && !pipWinRef.current.closed) {
      pipWinRef.current.close();
      pipWinRef.current = null;
      setPipActive(false);
      return;
    }

    if (!window.documentPictureInPicture) {
      setMiniOpen(true);
      return;
    }

    try {
      const pw = await window.documentPictureInPicture.requestWindow({
        width: 332,
        height: 220
      });
      pipWinRef.current = pw;
      setPipActive(true);

      const d = pw.document;
      d.title = 'NoAppMusic — Mini Player';
      d.body.style.margin = '0';
      d.body.style.padding = '14px';
      d.body.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      d.body.innerHTML = `
        <style>
          * { box-sizing: border-box; }
          .row { display:flex; align-items:center; gap:10px; }
          .cover { width:48px; height:48px; object-fit:cover; border-radius:2px; border:1px solid var(--pip-rule); flex-shrink:0; }
          .meta { min-width:0; flex:1; }
          .title { font-weight:700; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
          .artist { font-size:11.5px; color:var(--pip-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:2px; }
          .bar { height:3px; background:var(--pip-rule); margin:14px 0 4px; cursor:pointer; }
          .fill { height:100%; width:0%; background:var(--pip-accent); }
          .times { display:flex; justify-content:space-between; font-size:10px; color:var(--pip-muted); font-family:monospace; }
          .ctrls { display:flex; align-items:center; justify-content:center; gap:10px; margin-top:12px; }
          button { background:transparent; color:inherit; border:1px solid var(--pip-rule); border-radius:2px; height:32px; min-width:34px; cursor:pointer; font-size:12px; font-weight:700; padding:0 8px; }
          button:hover { border-color:var(--pip-accent); color:var(--pip-accent); }
          #pipPlayBtn { background:var(--pip-accent); border-color:var(--pip-accent); color:#0c0c0c; width:40px; }
          .tag { font-family:monospace; font-size:10.5px; }
        </style>
        <div class="row">
          <img id="pipCover" class="cover" src="/image/img1.jpg" alt="" />
          <div class="meta">
            <div id="pipTitle" class="title">NoAppMusic</div>
            <div id="pipArtist" class="artist">Local library</div>
          </div>
          <button id="pipThemeBtn" title="Toggle theme">◐</button>
        </div>
        <div id="pipBar" class="bar"><div id="pipFill" class="fill"></div></div>
        <div class="times"><span id="pipCur">0:00</span><span id="pipDur">0:00</span></div>
        <div class="ctrls">
          <button id="pipPrevBtn" title="Previous">⏮</button>
          <button id="pipPlayBtn" title="Play / Pause">▶</button>
          <button id="pipNextBtn" title="Next">⏭</button>
          <button id="pipMuteBtn" title="Mute">🔇</button>
          <button id="pipBoostBtn" class="tag" title="Cycle 100/200/300% boost"><span id="pipBoostVal">100%</span></button>
        </div>
      `;

      d.getElementById('pipPrevBtn')?.addEventListener('click', () => exec('prev'));
      d.getElementById('pipPlayBtn')?.addEventListener('click', () => exec('playPause'));
      d.getElementById('pipNextBtn')?.addEventListener('click', () => exec('next'));
      d.getElementById('pipMuteBtn')?.addEventListener('click', () => exec('toggleMute'));
      d.getElementById('pipThemeBtn')?.addEventListener('click', () => exec('toggleTheme'));
      d.getElementById('pipBoostBtn')?.addEventListener('click', () => {
        const cur = window.__NOAPPMUSIC_BRIDGE__?.getState().volumeBoost || 1;
        const next = cur >= 2.9 ? 1 : cur >= 1.9 ? 3 : 2;
        exec('setBoost', next);
      });
      d.getElementById('pipBar')?.addEventListener('click', ev => {
        const st = window.__NOAPPMUSIC_BRIDGE__?.getState();
        if (!st || !st.duration) return;
        const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        exec('seek', pct * st.duration);
      });

      pw.addEventListener('pagehide', () => {
        pipWinRef.current = null;
        setPipActive(false);
      });

      readBridge();
    } catch {
      setMiniOpen(true);
    }
  };

  const readLocalPrefs = () => {
    try {
      const raw = localStorage.getItem('noappmusic_state_v1');
      if (!raw) return { extPromptEnabled: true, extPromptDismissed: false };
      const parsed = JSON.parse(raw) as { extPromptEnabled?: boolean; extPromptDismissed?: boolean };
      return {
        extPromptEnabled: parsed.extPromptEnabled !== false,
        extPromptDismissed: Boolean(parsed.extPromptDismissed)
      };
    } catch {
      return { extPromptEnabled: true, extPromptDismissed: false };
    }
  };

  const fallbackPrefs = mounted ? readLocalPrefs() : { extPromptEnabled: false, extPromptDismissed: true };
  const promptEnabled = bridge ? bridge.extPromptEnabled : fallbackPrefs.extPromptEnabled;
  const promptDismissed = bridge ? bridge.extPromptDismissed : fallbackPrefs.extPromptDismissed;

  const showPrompt =
    mounted &&
    !extInstalled &&
    promptEnabled &&
    !promptDismissed &&
    !sessionDismissed;

  const showMiniTab =
    Boolean(bridge && bridge.miniTabEnabled && (extInstalled || miniOpen));

  const pct =
    bridge && bridge.duration > 0 ? Math.min(100, (bridge.currentTime / bridge.duration) * 100) : 0;

  return (
    <>
      {/* Download Prompt Banner (shown only when extension not installed & enabled in Settings) */}
      {showPrompt && (
        <div
          role="region"
          aria-label="Download NoAppMusic browser extension"
          style={{
            position: 'fixed',
            right: 20,
            bottom: 94,
            zIndex: 620,
            width: 'min(340px, calc(100vw - 32px))',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--rule-strong)',
            boxShadow: 'var(--shadow-lg)',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--accent)', letterSpacing: '0.7px', textTransform: 'uppercase', marginBottom: 4 }}>
                Browser Extension
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
                Want the mini-player extension?
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSessionDismissed(true)}
              aria-label="Close extension prompt"
              className="icon-btn btn-xs"
            >
              <CloseRoundedIcon sx={{ fontSize: 16 }} />
            </button>
          </div>

          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45, margin: 0 }}>
            Control play, next, previous, volume boost (300%), and minimal settings from any browser tab — with an always-on-top mini window.
          </p>

          {showGuide && (
            <div style={{ borderTop: '1px solid var(--rule)', paddingTop: 8, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              1. Unzip <code>noappmusic-extension.zip</code><br />
              2. Open <code>chrome://extensions</code> → Developer mode<br />
              3. Click <strong>Load unpacked</strong> &amp; pick the folder
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <a
              href="/noappmusic-extension.zip"
              download="noappmusic-extension.zip"
              className="btn-primary"
              style={{ height: 34, padding: '0 14px', fontSize: 12, textDecoration: 'none', gap: 6 }}
            >
              <DownloadRoundedIcon sx={{ fontSize: 15 }} />
              <span>Download .zip</span>
            </a>
            <button
              type="button"
              onClick={() => setShowGuide(g => !g)}
              className="outline-pill-btn"
              style={{ height: 34, padding: '0 10px', fontSize: 10.5 }}
            >
              {showGuide ? 'Hide steps' : 'How to install'}
            </button>
            <button
              type="button"
              onClick={() => exec('dismissExtPrompt')}
              style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto', textDecoration: 'underline' }}
            >
              Don&apos;t ask
            </button>
          </div>
        </div>
      )}

      {/* Small Floating Mini Tab in Main Window (when extension is installed & toggled on in Settings) */}
      {showMiniTab && bridge && (
        <div
          style={{
            position: 'fixed',
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 610,
            display: 'flex',
            alignItems: 'center'
          }}
        >
          {miniOpen && (
            <div
              style={{
                width: 286,
                background: 'var(--bg-black)',
                border: '1px solid var(--rule-strong)',
                borderRight: 'none',
                boxShadow: 'var(--shadow-lg)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--rule)', paddingBottom: 8 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--accent)' }}>
                  Mini Deck {extVersion ? `· v${extVersion}` : ''}
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {bridge.alwaysOnTopEnabled && (
                    <button
                      type="button"
                      className={`icon-btn btn-xs${pipActive ? ' active' : ''}`}
                      onClick={() => void openAlwaysOnTopPiP()}
                      title={pipActive ? 'Close Always-on-Top window' : 'Pin Always-on-Top (PiP)'}
                      aria-label="Toggle always-on-top mini window"
                    >
                      <PushPinRoundedIcon sx={{ fontSize: 15 }} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn btn-xs"
                    onClick={() => exec('openSettings')}
                    title="Extension settings"
                    aria-label="Extension settings"
                  >
                    <SettingsRoundedIcon sx={{ fontSize: 15 }} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn btn-xs"
                    onClick={() => setMiniOpen(false)}
                    title="Collapse mini tab"
                    aria-label="Collapse mini tab"
                  >
                    <CloseRoundedIcon sx={{ fontSize: 15 }} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={bridge.cover}
                  alt=""
                  style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 2, border: '1px solid var(--rule)', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {bridge.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {bridge.artist}
                  </div>
                </div>
              </div>

              <div>
                <div
                  onClick={e => {
                    if (!bridge.duration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const p = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    exec('seek', p * bridge.duration);
                  }}
                  style={{ height: 3, background: 'var(--rule-strong)', cursor: 'pointer' }}
                >
                  <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', marginTop: 4 }}>
                  <span>{fmtTime(bridge.currentTime)}</span>
                  <span>{fmtTime(bridge.duration)}</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <button type="button" className={`icon-btn btn-xs${bridge.shuffle ? ' active' : ''}`} onClick={() => exec('toggleShuffle')} aria-label="Shuffle">
                  <ShuffleRoundedIcon sx={{ fontSize: 15 }} />
                </button>
                <button type="button" className="icon-btn btn-xs" onClick={() => exec('prev')} aria-label="Previous">
                  <SkipPreviousRoundedIcon sx={{ fontSize: 18 }} />
                </button>
                <button
                  type="button"
                  onClick={() => exec('playPause')}
                  aria-label="Play or pause"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 2,
                    background: 'var(--ink-solid)',
                    color: 'var(--ink-contrast)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {bridge.isPlaying ? <PauseRoundedIcon sx={{ fontSize: 18 }} /> : <PlayArrowRoundedIcon sx={{ fontSize: 18 }} />}
                </button>
                <button type="button" className="icon-btn btn-xs" onClick={() => exec('next')} aria-label="Next">
                  <SkipNextRoundedIcon sx={{ fontSize: 18 }} />
                </button>
                <button type="button" className={`icon-btn btn-xs${bridge.repeat !== 'off' ? ' active' : ''}`} onClick={() => exec('cycleRepeat')} aria-label="Repeat">
                  <RepeatRoundedIcon sx={{ fontSize: 15 }} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, borderTop: '1px solid var(--rule)', paddingTop: 8 }}>
                <button type="button" className={`icon-btn btn-xs${bridge.muted ? ' active' : ''}`} onClick={() => exec('toggleMute')} aria-label="Mute">
                  {bridge.muted ? <VolumeOffRoundedIcon sx={{ fontSize: 15 }} /> : <VolumeUpRoundedIcon sx={{ fontSize: 15 }} />}
                </button>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[1, 2, 3].map(f => (
                    <button
                      key={f}
                      type="button"
                      className={`folder-mini-btn${Math.abs(bridge.volumeBoost - f) < 0.05 ? ' play' : ''}`}
                      onClick={() => exec('setBoost', f)}
                      style={{ padding: '3px 6px', fontSize: 9.5 }}
                    >
                      {f * 100}%
                    </button>
                  ))}
                </div>
                {bridge.alwaysOnTopEnabled && (
                  <button
                    type="button"
                    className="folder-mini-btn"
                    onClick={() => void openAlwaysOnTopPiP()}
                    title="Pop out Always-on-Top window"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '3px 6px', fontSize: 9.5 }}
                  >
                    <OpenInNewRoundedIcon sx={{ fontSize: 11 }} />
                    <span>Top</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Edge Tab Handle */}
          <button
            type="button"
            onClick={() => setMiniOpen(o => !o)}
            title={miniOpen ? 'Collapse Mini Deck' : 'Open Mini Deck'}
            aria-label={miniOpen ? 'Collapse Mini Deck' : 'Open Mini Deck'}
            style={{
              width: 28,
              height: 82,
              background: 'var(--bg-black)',
              border: '1px solid var(--rule-strong)',
              borderRight: 'none',
              color: bridge.isPlaying ? 'var(--accent)' : 'var(--text-primary)',
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              letterSpacing: '0.6px',
              writingMode: 'vertical-rl',
              textOrientation: 'mixed'
            }}
          >
            <span>{bridge.isPlaying ? '● MINI' : 'MINI'}</span>
          </button>
        </div>
      )}
    </>
  );
}
