'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import ExtensionRoundedIcon from '@mui/icons-material/ExtensionRounded';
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

type BorderEdge = 'left' | 'right' | 'top' | 'bottom';

interface BorderPos {
  edge: BorderEdge;
  ratio: number; // 0..1 along the snapped edge
}

const BORDER_POS_KEY = 'noappmusic_ext_orb_pos_v1';
const DECK_POS_KEY = 'noappmusic_mini_deck_pos_v1';
const DECK_W = 286;
const DECK_H = 248;
const ORB_SIZE = 44;
const EDGE_MARGIN = 10;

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

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function computeSnappedCoords(pos: BorderPos, vw: number, vh: number): { x: number; y: number } {
  const minX = EDGE_MARGIN;
  const maxX = Math.max(EDGE_MARGIN, vw - ORB_SIZE - EDGE_MARGIN);
  const minY = 66; // clear header
  const maxY = Math.max(minY, vh - ORB_SIZE - 84); // clear player bar

  if (pos.edge === 'left') {
    return { x: EDGE_MARGIN, y: minY + clamp(pos.ratio, 0, 1) * (maxY - minY) };
  }
  if (pos.edge === 'right') {
    return { x: maxX, y: minY + clamp(pos.ratio, 0, 1) * (maxY - minY) };
  }
  if (pos.edge === 'top') {
    return { x: minX + clamp(pos.ratio, 0, 1) * (maxX - minX), y: 64 };
  }
  return { x: minX + clamp(pos.ratio, 0, 1) * (maxX - minX), y: maxY };
}

function snapPointToNearestBorder(clientX: number, clientY: number, vw: number, vh: number): BorderPos {
  const minX = EDGE_MARGIN;
  const maxX = Math.max(EDGE_MARGIN, vw - ORB_SIZE - EDGE_MARGIN);
  const minY = 66;
  const maxY = Math.max(minY, vh - ORB_SIZE - 84);

  const cx = clamp(clientX, minX, maxX);
  const cy = clamp(clientY, minY, maxY);

  const dLeft = cx - minX;
  const dRight = maxX - cx;
  const dTop = cy - minY;
  const dBottom = maxY - cy;

  const minDist = Math.min(dLeft, dRight, dTop, dBottom);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  if (minDist === dLeft) return { edge: 'left', ratio: (cy - minY) / spanY };
  if (minDist === dRight) return { edge: 'right', ratio: (cy - minY) / spanY };
  if (minDist === dTop) return { edge: 'top', ratio: (cx - minX) / spanX };
  return { edge: 'bottom', ratio: (cx - minX) / spanX };
}

function loadBorderPos(): BorderPos {
  try {
    const raw = localStorage.getItem(BORDER_POS_KEY);
    if (!raw) return { edge: 'right', ratio: 0.72 };
    const parsed = JSON.parse(raw) as Partial<BorderPos>;
    if (parsed.edge && ['left', 'right', 'top', 'bottom'].includes(parsed.edge) && typeof parsed.ratio === 'number') {
      return { edge: parsed.edge, ratio: clamp(parsed.ratio, 0, 1) };
    }
  } catch {
    // Ignore restricted storage
  }
  return { edge: 'right', ratio: 0.72 };
}

export default function ExtensionControls() {
  const [extInstalled, setExtInstalled] = useState(false);
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [bridge, setBridge] = useState<BridgeState | null>(null);
  const [miniOpen, setMiniOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [apkDismissed, setApkDismissed] = useState(false);
  const [latestApkVersion, setLatestApkVersion] = useState<string | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  // When user clicks X (not "Don't ask"), collapse prompt into border-locked rounded orb
  const [collapsedToOrb, setCollapsedToOrb] = useState(false);
  const [orbPos, setOrbPos] = useState<BorderPos>({ edge: 'right', ratio: 0.72 });
  const [deckPos, setDeckPos] = useState<{ x: number; y: number } | null>(null);
  const [vp, setVp] = useState<{ w: number; h: number }>({ w: 1280, h: 800 });
  const [pipActive, setPipActive] = useState(false);

  const pipWinRef = useRef<Window | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const deckDragRef = useRef<{ active: boolean; offsetX: number; offsetY: number }>({
    active: false,
    offsetX: 0,
    offsetY: 0
  });
  const dragStateRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0
  });

  const readBridge = useCallback(() => {
    const b = window.__NOAPPMUSIC_BRIDGE__;
    if (b) setBridge(b.getState());
  }, []);

  const exec = useCallback((command: string, value?: unknown) => {
    const b = window.__NOAPPMUSIC_BRIDGE__;
    if (!b) return;
    setBridge(b.exec(command, value));
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/apk-version.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { version?: string } | null) => {
        if (cancelled || !data || typeof data.version !== 'string') return;
        const ver = data.version.trim();
        if (!ver) return;
        setLatestApkVersion(ver);
        try {
          setUpdateDismissed(localStorage.getItem(`noappmusic_apk_update_dismissed_${ver}`) === '1');
        } catch {
          // Ignore restricted storage
        }
      })
      .catch(() => {
        // Ignore network errors (offline / no version manifest)
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setMounted(true);
    try {
      setApkDismissed(localStorage.getItem('noappmusic_apk_prompt_dismissed') === '1');
    } catch {
      // Ignore restricted storage
    }
    setOrbPos(loadBorderPos());
    try {
      const savedDeck = localStorage.getItem(DECK_POS_KEY);
      if (savedDeck) {
        const p = JSON.parse(savedDeck) as { x?: number; y?: number };
        if (typeof p.x === 'number' && typeof p.y === 'number') {
          setDeckPos({
            x: clamp(p.x, 8, Math.max(8, window.innerWidth - DECK_W - 8)),
            y: clamp(p.y, 8, Math.max(8, window.innerHeight - DECK_H - 8))
          });
        }
      }
    } catch {
      // Ignore restricted storage
    }
    setVp({ w: window.innerWidth, h: window.innerHeight });

    const onResize = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
      setDeckPos(prev =>
        prev
          ? {
              x: clamp(prev.x, 8, Math.max(8, window.innerWidth - DECK_W - 8)),
              y: clamp(prev.y, 8, Math.max(8, window.innerHeight - DECK_H - 8))
            }
          : prev
      );
    };
    window.addEventListener('resize', onResize);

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
        setExtVersion(e.data.version || '1.1.0');
      }
    };
    const onPrefs = () => {
      readBridge();
      setCollapsedToOrb(false);
    };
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
      window.removeEventListener('resize', onResize);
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
    const rootStyle = getComputedStyle(document.documentElement);
    const liveAccent = rootStyle.getPropertyValue('--accent').trim() || (isLight ? '#e84118' : '#ff7a59');
    const liveAccentInk = rootStyle.getPropertyValue('--accent-ink').trim() || (isLight ? '#ffffff' : '#0c0c0c');

    d.documentElement.style.setProperty('--pip-bg', isLight ? '#f5f4f0' : '#0c0c0c');
    d.documentElement.style.setProperty('--pip-ink', isLight ? '#111111' : '#f2f1ed');
    d.documentElement.style.setProperty('--pip-muted', isLight ? '#5e5c56' : '#98958d');
    d.documentElement.style.setProperty('--pip-rule', isLight ? 'rgba(17,17,17,0.13)' : 'rgba(242,241,237,0.13)');
    d.documentElement.style.setProperty('--pip-rule-strong', isLight ? 'rgba(17,17,17,0.28)' : 'rgba(242,241,237,0.28)');
    d.documentElement.style.setProperty('--pip-accent', liveAccent);
    d.documentElement.style.setProperty('--pip-accent-ink', liveAccentInk);

    const img = d.getElementById('pipCover') as HTMLImageElement | null;
    if (img && bridge.cover) img.src = bridge.cover;
    const t = d.getElementById('pipTitle');
    if (t) t.textContent = bridge.title;
    const a = d.getElementById('pipArtist');
    if (a) a.textContent = bridge.artist;

    const playSvg = d.getElementById('pipPlaySvg');
    const pauseSvg = d.getElementById('pipPauseSvg');
    if (playSvg) playSvg.style.display = bridge.isPlaying ? 'none' : 'block';
    if (pauseSvg) pauseSvg.style.display = bridge.isPlaying ? 'block' : 'none';

    const muteOn = d.getElementById('pipMuteOn');
    const muteOff = d.getElementById('pipMuteOff');
    if (muteOn) muteOn.style.display = bridge.muted ? 'none' : 'block';
    if (muteOff) muteOff.style.display = bridge.muted ? 'block' : 'none';

    d.getElementById('pipShuffleBtn')?.classList.toggle('active', bridge.shuffle);
    d.getElementById('pipRepeatBtn')?.classList.toggle('active', bridge.repeat !== 'off');
    d.getElementById('pipMuteBtn')?.classList.toggle('active', bridge.muted);

    d.querySelectorAll('[data-pip-boost]').forEach(el => {
      const f = Number((el as HTMLElement).dataset.pipBoost);
      el.classList.toggle('active', Math.abs(bridge.volumeBoost - f) < 0.05);
    });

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
        width: 300,
        height: 244
      });
      pipWinRef.current = pw;
      setPipActive(true);

      const d = pw.document;
      d.title = 'NoAppMusic — Mini Deck';
      d.body.innerHTML = `
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          html, body {
            width: 100%;
            height: 100%;
            background: var(--pip-bg, #0c0c0c);
            color: var(--pip-ink, #f2f1ed);
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            overflow: hidden;
            user-select: none;
          }
          .deck {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            height: 100%;
            padding: 14px 16px;
            gap: 12px;
          }
          .head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--pip-rule);
          }
          .eyebrow {
            font-family: ui-monospace, SFMono-Regular, monospace;
            font-size: 10px;
            letter-spacing: 0.7px;
            text-transform: uppercase;
            color: var(--pip-accent);
          }
          .head-actions { display: flex; gap: 4px; }
          .icon-btn {
            width: 26px;
            height: 26px;
            border: 1px solid transparent;
            border-radius: 2px;
            background: transparent;
            color: var(--pip-muted);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          }
          .icon-btn:hover { color: var(--pip-ink); background: rgba(128,128,128,0.1); }
          .icon-btn.active { color: var(--pip-accent); }
          .track { display: flex; align-items: center; gap: 11px; }
          .cover {
            width: 46px;
            height: 46px;
            object-fit: cover;
            border-radius: 2px;
            border: 1px solid var(--pip-rule);
            flex-shrink: 0;
          }
          .meta { min-width: 0; flex: 1; }
          .title {
            font-weight: 700;
            font-size: 14px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .artist {
            font-size: 11.5px;
            color: var(--pip-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 2px;
          }
          .bar {
            height: 3px;
            background: var(--pip-rule-strong);
            cursor: pointer;
          }
          .fill { height: 100%; width: 0%; background: var(--pip-accent); }
          .times {
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            color: var(--pip-muted);
            font-family: ui-monospace, SFMono-Regular, monospace;
            margin-top: 4px;
          }
          .ctrls {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
          }
          .play-btn {
            width: 38px;
            height: 38px;
            border-radius: 2px;
            border: none;
            background: var(--pip-ink);
            color: var(--pip-bg);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
          }
          .play-btn:hover {
            background: var(--pip-accent);
            color: var(--pip-accent-ink);
          }
          .foot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            padding-top: 8px;
            border-top: 1px solid var(--pip-rule);
          }
          .boost-group { display: flex; gap: 4px; }
          .mini-btn {
            padding: 4px 7px;
            border: 1px solid var(--pip-rule-strong);
            border-radius: 2px;
            background: transparent;
            color: var(--pip-ink);
            font-family: ui-monospace, SFMono-Regular, monospace;
            font-size: 9.5px;
            font-weight: 700;
            cursor: pointer;
          }
          .mini-btn:hover { border-color: var(--pip-accent); color: var(--pip-accent); }
          .mini-btn.active {
            background: var(--pip-ink);
            border-color: var(--pip-ink);
            color: var(--pip-bg);
          }
        </style>
        <div class="deck">
          <div class="head">
            <span class="eyebrow">Mini Deck${extVersion ? ` · v${extVersion}` : ''}</span>
            <div class="head-actions">
              <button class="icon-btn" id="pipThemeBtn" title="Toggle theme" aria-label="Toggle theme">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>
              </button>
              <button class="icon-btn" id="pipCloseBtn" title="Close" aria-label="Close">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>

          <div class="track">
            <img id="pipCover" class="cover" src="/image/img1.jpg" alt="" />
            <div class="meta">
              <div id="pipTitle" class="title">NoAppMusic</div>
              <div id="pipArtist" class="artist">Local library</div>
            </div>
          </div>

          <div>
            <div id="pipBar" class="bar"><div id="pipFill" class="fill"></div></div>
            <div class="times"><span id="pipCur">0:00</span><span id="pipDur">0:00</span></div>
          </div>

          <div class="ctrls">
            <button class="icon-btn" id="pipShuffleBtn" title="Shuffle" aria-label="Shuffle">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
            </button>
            <button class="icon-btn" id="pipPrevBtn" title="Previous" aria-label="Previous">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>
            </button>
            <button class="play-btn" id="pipPlayBtn" title="Play / Pause" aria-label="Play or pause">
              <svg id="pipPlaySvg" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
              <svg id="pipPauseSvg" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style="display:none"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>
            </button>
            <button class="icon-btn" id="pipNextBtn" title="Next" aria-label="Next">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M16 6h2v12h-2zm-10 12l8.5-6L6 6z"/></svg>
            </button>
            <button class="icon-btn" id="pipRepeatBtn" title="Repeat" aria-label="Repeat">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
            </button>
          </div>

          <div class="foot">
            <button class="icon-btn" id="pipMuteBtn" title="Mute" aria-label="Mute">
              <svg id="pipMuteOn" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
              <svg id="pipMuteOff" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" style="display:none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
            </button>
            <div class="boost-group">
              <button class="mini-btn" data-pip-boost="1">100%</button>
              <button class="mini-btn" data-pip-boost="2">200%</button>
              <button class="mini-btn" data-pip-boost="3">300%</button>
            </div>
            <button class="mini-btn" id="pipCloseBtn2" title="Back to tab">BACK</button>
          </div>
        </div>
      `;

      d.getElementById('pipShuffleBtn')?.addEventListener('click', () => exec('toggleShuffle'));
      d.getElementById('pipPrevBtn')?.addEventListener('click', () => exec('prev'));
      d.getElementById('pipPlayBtn')?.addEventListener('click', () => exec('playPause'));
      d.getElementById('pipNextBtn')?.addEventListener('click', () => exec('next'));
      d.getElementById('pipRepeatBtn')?.addEventListener('click', () => exec('cycleRepeat'));
      d.getElementById('pipMuteBtn')?.addEventListener('click', () => exec('toggleMute'));
      d.getElementById('pipThemeBtn')?.addEventListener('click', () => exec('toggleTheme'));
      d.getElementById('pipCloseBtn')?.addEventListener('click', () => pw.close());
      d.getElementById('pipCloseBtn2')?.addEventListener('click', () => {
        window.focus();
        pw.close();
      });
      d.querySelectorAll('[data-pip-boost]').forEach(btn => {
        btn.addEventListener('click', () => exec('setBoost', Number((btn as HTMLElement).dataset.pipBoost)));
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

  // Free viewport drag for the expanded Mini Deck
  const onDeckPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = deckRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    deckDragRef.current = {
      active: true,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
  };

  const onDeckPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!deckDragRef.current.active) return;
    const h = deckRef.current?.offsetHeight || DECK_H;
    const x = clamp(e.clientX - deckDragRef.current.offsetX, 8, Math.max(8, window.innerWidth - DECK_W - 8));
    const y = clamp(e.clientY - deckDragRef.current.offsetY, 8, Math.max(8, window.innerHeight - h - 8));
    setDeckPos({ x, y });
  };

  const onDeckPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!deckDragRef.current.active) return;
    deckDragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
    const h = deckRef.current?.offsetHeight || DECK_H;
    const x = clamp(e.clientX - deckDragRef.current.offsetX, 8, Math.max(8, window.innerWidth - DECK_W - 8));
    const y = clamp(e.clientY - deckDragRef.current.offsetY, 8, Math.max(8, window.innerHeight - h - 8));
    const next = { x, y };
    setDeckPos(next);
    try {
      localStorage.setItem(DECK_POS_KEY, JSON.stringify(next));
    } catch {
      // Ignore restricted storage
    }
  };

  // Pointer drag strictly snapped to viewport borders
  const onOrbPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY
    };
  };

  const onOrbPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = Math.abs(e.clientX - dragStateRef.current.startX);
    const dy = Math.abs(e.clientY - dragStateRef.current.startY);
    if (dx > 4 || dy > 4) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      const snapped = snapPointToNearestBorder(
        e.clientX - ORB_SIZE / 2,
        e.clientY - ORB_SIZE / 2,
        window.innerWidth,
        window.innerHeight
      );
      setOrbPos(snapped);
    }
  };

  const onOrbPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStateRef.current.active) return;
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    if (wasMoved) {
      const snapped = snapPointToNearestBorder(
        e.clientX - ORB_SIZE / 2,
        e.clientY - ORB_SIZE / 2,
        window.innerWidth,
        window.innerHeight
      );
      setOrbPos(snapped);
      try {
        localStorage.setItem(BORDER_POS_KEY, JSON.stringify(snapped));
      } catch {
        // Ignore storage errors
      }
    } else {
      // Clean click re-opens the extension modal card
      setCollapsedToOrb(false);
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

  const compareVersions = (a: string, b: string): number => {
    const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
    const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const da = pa[i] ?? 0;
      const db = pb[i] ?? 0;
      if (da !== db) return da < db ? -1 : 1;
    }
    return 0;
  };

  const isMobile =
    vp.w <= 820 ||
    (mounted && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''));
  const appVersionMatch =
    mounted ? (navigator.userAgent || '').match(/NoAppMusicApp\/([\d.]+)/i) : null;
  const isInsideAndroidApp =
    mounted && /NoAppMusicApp/i.test(navigator.userAgent || '');
  const installedApkVersion = appVersionMatch ? appVersionMatch[1] : (isInsideAndroidApp ? '1.0.0' : null);
  const apkUpdateAvailable =
    Boolean(isInsideAndroidApp && latestApkVersion && installedApkVersion && compareVersions(installedApkVersion, latestApkVersion) < 0);

  const promptEligible = mounted && !isMobile && !extInstalled && promptEnabled && !promptDismissed;
  const apkPromptEligible = mounted && isMobile && (
    apkUpdateAvailable
      ? !updateDismissed
      : (!isInsideAndroidApp && !apkDismissed)
  );
  const showPrompt = promptEligible && !collapsedToOrb;
  const showApkPrompt = apkPromptEligible && !collapsedToOrb;
  const showOrb = (promptEligible || apkPromptEligible) && collapsedToOrb;

  const dismissApkPrompt = () => {
    if (apkUpdateAvailable && latestApkVersion) {
      setUpdateDismissed(true);
      try {
        localStorage.setItem(`noappmusic_apk_update_dismissed_${latestApkVersion}`, '1');
      } catch {
        // Ignore storage errors
      }
      return;
    }
    setApkDismissed(true);
    try {
      localStorage.setItem('noappmusic_apk_prompt_dismissed', '1');
    } catch {
      // Ignore storage errors
    }
  };

  const showMiniTab = Boolean(bridge && (miniOpen || (bridge.miniTabEnabled && extInstalled)));
  const pct = bridge && bridge.duration > 0 ? Math.min(100, (bridge.currentTime / bridge.duration) * 100) : 0;

  const orbCoords = computeSnappedCoords(orbPos, vp.w, vp.h);

  return (
    <>
      {/* Mobile Android App Download APK Prompt */}
      {showApkPrompt && (
        <div
          role="region"
          aria-label={apkUpdateAvailable ? 'Update NoAppMusic Android app' : 'Download NoAppMusic Android app'}
          style={{
            position: 'fixed',
            right: 16,
            left: 16,
            bottom: 136,
            zIndex: 620,
            maxWidth: 360,
            marginLeft: 'auto',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--rule-strong)',
            boxShadow: 'var(--shadow-lg)',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--accent)', letterSpacing: '0.7px', textTransform: 'uppercase', marginBottom: 4 }}>
                {apkUpdateAvailable ? `Update Available · v${latestApkVersion}` : 'Android App'}
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
                {apkUpdateAvailable ? 'Update the NoAppMusic app?' : 'Install the NoAppMusic app?'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCollapsedToOrb(true)}
              title="Minimize to border button"
              aria-label={apkUpdateAvailable ? 'Minimize APK update prompt' : 'Minimize APK download prompt'}
              className="icon-btn btn-xs"
            >
              <CloseRoundedIcon sx={{ fontSize: 16 }} />
            </button>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45, margin: 0 }}>
            {apkUpdateAvailable
              ? `A newer version (v${latestApkVersion}) is ready. You are currently on v${installedApkVersion}. Update for the latest fixes and improvements.`
              : 'Open NoAppMusic as a standalone app with smoother playback and quick access from your home screen.'}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <a
              href="/noappmusic.apk"
              download="noappmusic.apk"
              className="btn-primary"
              style={{ height: 36, padding: '0 14px', fontSize: 12, textDecoration: 'none', gap: 6 }}
            >
              <DownloadRoundedIcon sx={{ fontSize: 16 }} />
              <span>{apkUpdateAvailable ? 'Update APK' : 'Download APK'}</span>
            </a>
            <button
              type="button"
              onClick={dismissApkPrompt}
              style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto', textDecoration: 'underline' }}
            >
              {apkUpdateAvailable ? 'Later' : "Don't ask"}
            </button>
          </div>
        </div>
      )}

      {/* Download Prompt Modal Card */}
      {showPrompt && (
        <div
          role="region"
          aria-label="Download NoAppMusic browser extension"
          style={{
            position: 'fixed',
            right: 20,
            bottom: 94,
            zIndex: 620,
            width: 'min(346px, calc(100vw - 32px))',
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
              onClick={() => setCollapsedToOrb(true)}
              title="Minimize to border button"
              aria-label="Minimize extension prompt"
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
            <Link
              href="/extension"
              style={{ fontSize: 11, color: 'var(--text-primary)', textDecoration: 'underline' }}
            >
              Details
            </Link>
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

      {/* Draggable Border-Only Rounded-Full Extension Icon Button */}
      {showOrb && (
        <button
          type="button"
          onPointerDown={onOrbPointerDown}
          onPointerMove={onOrbPointerMove}
          onPointerUp={onOrbPointerUp}
          title="NoAppMusic Extension (click to open, drag along border)"
          aria-label="Open extension download prompt"
          style={{
            position: 'fixed',
            left: orbCoords.x,
            top: orbCoords.y,
            width: ORB_SIZE,
            height: ORB_SIZE,
            borderRadius: '9999px',
            background: 'var(--ink-solid)',
            color: 'var(--ink-contrast)',
            border: '2px solid var(--accent)',
            boxShadow: 'var(--shadow-lg)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'grab',
            touchAction: 'none',
            userSelect: 'none',
            zIndex: 625,
            transition: dragStateRef.current.active ? 'none' : 'left 180ms ease, top 180ms ease'
          }}
        >
          <ExtensionRoundedIcon sx={{ fontSize: 21 }} />
        </button>
      )}

      {/* Small Floating Mini Tab in Main Window (freely draggable across viewport) */}
      {showMiniTab && bridge && (
        <>
          {miniOpen && (
            <div
              ref={deckRef}
              style={{
                position: 'fixed',
                left: deckPos ? clamp(deckPos.x, 8, Math.max(8, vp.w - DECK_W - 8)) : Math.max(8, vp.w - DECK_W - 40),
                top: deckPos ? clamp(deckPos.y, 8, Math.max(8, vp.h - DECK_H - 8)) : Math.max(66, Math.round((vp.h - DECK_H) / 2)),
                width: DECK_W,
                zIndex: 630,
                background: 'var(--bg-black)',
                border: '1px solid var(--rule-strong)',
                boxShadow: 'var(--shadow-lg)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
              }}
            >
              <div
                onPointerDown={onDeckPointerDown}
                onPointerMove={onDeckPointerMove}
                onPointerUp={onDeckPointerUp}
                title="Drag to move Mini Deck anywhere"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '1px solid var(--rule)',
                  paddingBottom: 8,
                  cursor: 'grab',
                  touchAction: 'none',
                  userSelect: 'none'
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--accent)' }}>
                  ⋮⋮ Mini Deck {extVersion ? `· v${extVersion}` : ''}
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
              position: 'fixed',
              right: 0,
              top: '50%',
              transform: 'translateY(-50%)',
              zIndex: 610,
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
        </>
      )}
    </>
  );
}
