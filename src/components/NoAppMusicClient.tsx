'use client';

import { useEffect } from 'react';
import Tooltip from '@mui/material/Tooltip';
import FolderOpenRoundedIcon from '@mui/icons-material/FolderOpenRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import KeyboardRoundedIcon from '@mui/icons-material/KeyboardRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import CloudAccountControls from '@/components/CloudAccountControls';
import HeaderOverflowMenu from '@/components/HeaderOverflowMenu';
import MotionProvider from '@/components/MotionProvider';
import { ThemeToggle } from '@/components/ThemeToggle';
import ExtensionControls from '@/components/ExtensionControls';

interface NoAppMusicClientProps {
  serverMode: 'local' | 'proxy';
  initialSiteContent?: Record<string, unknown> | null;
}

declare global {
  interface Window {
    __NOAPPMUSIC_BOOTED__?: boolean;
    __NOAPPMUSIC_ENGINE_LOADING__?: boolean;
    __NOAPPMUSIC_SITE_CONTENT__?: Record<string, unknown> | null;
  }
}

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-noappmusic-src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.dataset.noappmusicSrc = src;
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      resolve();
    }, { once: true });
    script.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
    document.body.appendChild(script);
  });
}

export default function NoAppMusicClient({ serverMode, initialSiteContent = null }: NoAppMusicClientProps) {
  useEffect(() => {
    window.__NOAPPMUSIC_SITE_CONTENT__ = initialSiteContent;
    if (initialSiteContent) {
      try {
        localStorage.setItem('noappmusic_site_content_v1', JSON.stringify(initialSiteContent));
      } catch {
        // Ignore storage quota errors
      }
    }
    let meta = document.querySelector('meta[name="noappmusic-server-mode"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'noappmusic-server-mode';
      document.head.appendChild(meta);
    }
    meta.content = serverMode;

    if (window.__NOAPPMUSIC_BOOTED__) {
      const mainEl = document.getElementById('mainContent');
      if (mainEl && mainEl.childElementCount === 0) {
        // Fresh DOM remount after client-side navigation back from /pricing or /extension:
        // reload once so the imperative engine rebinds cleanly with zero duplicate listeners.
        window.location.reload();
      }
      return;
    }
    if (window.__NOAPPMUSIC_ENGINE_LOADING__) return;
    window.__NOAPPMUSIC_ENGINE_LOADING__ = true;

    (async () => {
      try {
        await loadScriptOnce('/engine/data.js');
        await loadScriptOnce('/engine/audio.js');
        await loadScriptOnce('/engine/scanner.js');
        await loadScriptOnce('/engine/script.js');
      } catch (err) {
        console.error('NoAppMusic engine failed to initialize:', err);
      } finally {
        window.__NOAPPMUSIC_ENGINE_LOADING__ = false;
      }
    })();
  }, [serverMode]);

  return (
    <>
      {/* Hidden Local Audio File & Folder Pickers */}
      <input
        type="file"
        id="localFileInput"
        accept="audio/*,.mp3,.wav,.ogg,.opus,.m4a,.m4b,.flac,.aac,.webm,.wma,.amr,.3gp"
        multiple
        hidden
      />
      <input
        type="file"
        id="playlistAudioFileInput"
        accept="audio/*,.mp3,.wav,.ogg,.opus,.m4a,.flac,.aac,.webm,.wma"
        multiple
        hidden
      />
      <input type="file" id="localFolderInput" multiple hidden {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} />
      <input type="file" id="importPlaylistInput" accept=".json,application/json" hidden />

      {/* Full-Window Drop Overlay for Local Audio Files & Folders */}
      <div id="dropOverlay" className="drop-overlay hidden" aria-hidden="true">
        <div className="drop-overlay-card flex flex-col items-center">
          <FolderOpenRoundedIcon sx={{ fontSize: 52 }} />
          <h2>Drop audio files or folders to play</h2>
          <p>Scans subfolders recursively for MP3, WAV, OGG, M4A, FLAC &amp; AAC — routed through live EQ &amp; visualizer</p>
        </div>
      </div>

      {/* Main App Shell — Swiss Editorial Listening Room */}
      <div id="app" className="app-shell">
        <MotionProvider />

        <header className="topbar select-none" role="banner">
          <div className="topbar-left flex items-center gap-3">
            <button
              type="button"
              className="icon-btn mobile-sidebar-trigger"
              id="mobileSidebarToggleBtn"
              title="Open Library & Playlists drawer"
              aria-label="Open Library & Playlists drawer"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="14" y2="18"></line></svg>
            </button>
            <button className="brand-btn" id="brandBtn" title="NoAppMusic Home" aria-label="NoAppMusic Home">
              <img src="/image/logo.svg" alt="NoAppMusic" className="brand-logo" />
              <span className="brand-name">NoAppMusic</span>
            </button>
            <div className="history-nav" aria-hidden="true">
              <button className="circle-icon-btn" id="navBackBtn" aria-label="Go back" disabled>
                <ChevronLeftRoundedIcon fontSize="small" />
              </button>
              <button className="circle-icon-btn" id="navForwardBtn" aria-label="Go forward" disabled>
                <ChevronRightRoundedIcon fontSize="small" />
              </button>
            </div>
          </div>

          {/* Clean 3-Link Primary Navigation (UI 2.0) */}
          <nav className="top-nav-pills" aria-label="Primary navigation">
            <button
              type="button"
              className="top-nav-tab active"
              data-topnav="home"
              onClick={() => document.getElementById('homeNavBtn')?.click()}
            >
              <span>Home</span>
            </button>
            <button
              type="button"
              className="top-nav-tab"
              data-topnav="local"
              onClick={() => (document.querySelector('.mobile-nav-btn[data-mnav="local"]') as HTMLElement | null)?.click()}
            >
              <span>Folders</span>
            </button>
            <a className="top-nav-tab" href="/pricing" style={{ textDecoration: 'none' }}>
              <span>Pricing</span>
            </a>
          </nav>

          {/* Compact Search trigger/bar integrated neatly */}
          <div className="topbar-center hidden-engine-bridge" id="topbarSearchBridge">
            <button className="circle-icon-btn home-pill-btn active" id="homeNavBtn" aria-label="Home">
              <HomeRoundedIcon fontSize="small" />
            </button>
            <div className="search-bar-wrap" id="globalSearchWrap">
              <SearchRoundedIcon className="search-bar-icon" fontSize="small" />
              <input type="text" id="globalSearchInput" className="search-bar-input" placeholder="Search songs, folders, artists…" autoComplete="off" aria-label="Search local folders, songs, artists, albums, playlists" />
              <button className="search-clear-btn hidden" id="searchClearBtn" title="Clear search" aria-label="Clear search">
                <CloseRoundedIcon sx={{ fontSize: 17 }} />
              </button>
              <span className="search-divider"></span>
              <Tooltip title="Browse genres" arrow>
                <button className="search-browse-btn" id="browseCategoriesBtn" aria-label="Browse genres">
                  <GridViewRoundedIcon sx={{ fontSize: 18 }} />
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="topbar-right flex items-center gap-1.5">
            <button className="offline-status-pill sr-keep" id="offlineStatusPill" title="Playback mode & offline status" aria-label="Offline status">
              <span className="status-dot"></span>
              <span id="offlineStatusLabel">Local Ready</span>
            </button>
            <Tooltip title="Open a music folder from your computer (works offline)" arrow>
              <button className="pill-accent-btn" id="openFolderTopBtn">
                <FolderOpenRoundedIcon sx={{ fontSize: 17 }} />
                <span>Open Folder</span>
              </button>
            </Tooltip>
            <button className="pill-ghost-btn sr-keep" id="uploadLocalTopBtn">
              <UploadFileRoundedIcon sx={{ fontSize: 17 }} />
              <span>Add Files</span>
            </button>
            <button className="icon-btn notif-btn sr-keep" id="notifBtn" aria-label="Notifications">
              <NotificationsRoundedIcon sx={{ fontSize: 20 }} />
              <span className="notif-dot" id="notifDot"></span>
            </button>
            <button className="icon-btn sr-keep" id="shortcutsTopBtn" aria-label="Keyboard shortcuts">
              <KeyboardRoundedIcon sx={{ fontSize: 20 }} />
            </button>
            <CloudAccountControls />
            <ThemeToggle
              id="themeToggleBtn"
              className="icon-btn"
              style={{
                border: '1px solid var(--rule-strong)',
                borderRadius: '2px',
                color: 'var(--text-primary)'
              }}
            />
            <HeaderOverflowMenu />
          </div>
        </header>

        {/* Main 3-Pane Workspace */}
        <div className="workspace" id="workspace">
          <div id="sidebarBackdrop" className="sidebar-backdrop hidden" aria-hidden="true"></div>
          <aside className="sidebar" id="sidebar" aria-label="Your Library">
            <div className="sidebar-header">
              <button className="library-toggle-btn" id="collapseSidebarBtn" title="Collapse / Expand Your Library">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                <span className="sidebar-label">Your Library</span>
              </button>
              <div className="sidebar-header-actions">
                <button className="icon-btn" id="sidebarOpenFolderBtn" title="Open local music folder" aria-label="Open local music folder">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>
                </button>
                <button className="icon-btn" id="createPlaylistBtn" title="Create playlist" aria-label="Create playlist">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                </button>
                <button className="icon-btn sidebar-label" id="importPlaylistBtn" title="Import playlist JSON" aria-label="Import playlist">
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                </button>
                <button className="icon-btn mobile-sidebar-close" id="closeMobileSidebarBtn" title="Close sidebar" aria-label="Close sidebar">
                  <CloseRoundedIcon sx={{ fontSize: 19 }} />
                </button>
              </div>
            </div>

            <div className="sidebar-filters sidebar-label" id="libraryFilterPills">
              <button className="filter-pill active" data-lib-filter="all">All</button>
              <button className="filter-pill" data-lib-filter="folders">Folders</button>
              <button className="filter-pill" data-lib-filter="playlists">Playlists</button>
              <button className="filter-pill" data-lib-filter="artists">Artists</button>
              <button className="filter-pill" data-lib-filter="albums">Albums</button>
            </div>

            <div className="sidebar-toolbar sidebar-label">
              <div className="lib-search-wrap">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                <input type="text" id="librarySearchInput" placeholder="Search in Library" autoComplete="off" />
              </div>
              <select id="librarySortSelect" className="lib-sort-select" title="Sort library" defaultValue="recents">
                <option value="recents">Recents</option>
                <option value="alpha">A–Z</option>
                <option value="creator">Creator</option>
              </select>
              <button className="icon-btn btn-xs" id="libraryViewToggleBtn" title="Toggle grid/list view" aria-label="Toggle library view">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
              </button>
            </div>

            <div className="library-scroll-host" data-os-scroll>
              <div className="library-list" id="libraryList" role="list"></div>
            </div>
          </aside>

          <div className="resize-handle" id="leftResizeHandle" title="Drag to resize sidebar"></div>

          <main className="main-body" id="mainBody" role="main" data-os-scroll>
            <div className="ambient-bg" id="ambientBg"></div>
            <div className="main-content" id="mainContent"></div>

            <section
              aria-label="About NoAppMusic"
              style={{
                borderTop: '1px solid var(--rule)',
                padding: '28px clamp(16px, 3vw, 32px) 12px',
                color: 'var(--text-secondary)',
                fontSize: '13.5px',
                lineHeight: 1.65,
                maxWidth: '1040px'
              }}
            >
              <h2
                style={{
                  fontSize: '15px',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  margin: '0 0 8px'
                }}
              >
                NoAppMusic — Free Local, Offline &amp; Browser Music Player
              </h2>
              <p style={{ margin: '0 0 10px' }}>
                Play music straight from your folders without installing a dedicated app, creating an account, or
                uploading files to a server. NoAppMusic supports MP3, FLAC, WAV, M4A, OGG, OPUS, AAC, and WebM audio
                directly in your browser with a 5-band graphic equalizer, 4-mode live audio visualizer, playlists,
                sleep timer, synced lyrics, and full offline PWA support.
              </p>
              <p style={{ margin: 0 }}>
                Comparing players? Read our{' '}
                <a
                  href="/top-10-music-players"
                  style={{ color: 'var(--accent)', textDecoration: 'underline', textUnderlineOffset: '3px' }}
                >
                  Top 10 Best Music Players in 2026 (Free &amp; Paid)
                </a>{' '}
                guide covering NoAppMusic alongside VLC, foobar2000, MusicBee, AIMP, Spotify, Apple Music, Poweramp,
                Roon, and TIDAL.
              </p>
            </section>

            <footer className="div-footer">
              <div className="footer-grid">
                <div className="footer-col">
                  <h4>NoAppMusic</h4>
                  <a className="footer-text" href="#about" data-footer-action="about">About us</a>
                  <a className="footer-text" href="/top-10-music-players">Top 10 Music Players</a>
                  <a className="footer-text" href="#local" data-footer-action="local">Local Folders</a>
                  <a className="footer-text" href="#wrapped" data-footer-action="wrapped">Listening Stats</a>
                  <a className="footer-text" href="#settings" data-footer-action="settings">Offline &amp; Settings</a>
                  <a className="footer-text" href="/noappmusic.apk" download="noappmusic.apk">Download Android App (APK)</a>
                </div>
                <div className="footer-col">
                  <h4>Communities</h4>
                  <a className="footer-text" href="#artists" data-footer-action="artists">For Artists</a>
                  <a className="footer-text" href="https://github.com/ShivamIT23/Collab_Spotify_Project" target="_blank" rel="noopener noreferrer" data-footer-action="source">Source code</a>
                  <a className="footer-text" href="https://github.com/ShivamIT23/Collab_Spotify_Project" target="_blank" rel="noopener noreferrer" data-footer-action="github">Git-Hub</a>
                </div>
                <div className="footer-col">
                  <h4>Features</h4>
                  <a className="footer-text" href="#eq" data-footer-action="eq">5-Band Equalizer</a>
                  <a className="footer-text" href="#visualizer" data-footer-action="visualizer">Audio Visualizer</a>
                  <a className="footer-text" href="#local" data-footer-action="local">Local File Player</a>
                </div>
                <div className="footer-col">
                  <h4>Shortcuts</h4>
                  <a className="footer-text" href="#shortcuts" data-footer-action="shortcuts">Keyboard Guide</a>
                  <a className="footer-text" href="#sleep" data-footer-action="sleep">Sleep Timer</a>
                  <a className="footer-text" href="#export" data-footer-action="export">Export Library</a>
                </div>
                <div className="footer-col">
                  <h4>OpnixLabs</h4>
                  <a className="footer-text" href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer">opnixlabs.com</a>
                  <a className="footer-text" href="https://opnixlabs.in" target="_blank" rel="noopener noreferrer">opnixlabs.in</a>
                  <a className="footer-text" href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer">shivam-gupta.in</a>
                  <a className="footer-text" href="https://truehook.opnixlabs.com" target="_blank" rel="noopener noreferrer">truehook.opnixlabs.com</a>
                </div>
              </div>
              <div className="footer-bottom">
                <div className="footer-legal">
                  <span>Made by <a className="footer-credit-link" href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer">Shivam Gupta</a> · <a className="footer-credit-link" href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer">OpnixLabs</a></span>
                  <span aria-hidden="true">•</span>
                  <a className="footer-credit-link" href="/privacy">Privacy</a>
                  <span aria-hidden="true">•</span>
                  <a className="footer-credit-link" href="/terms">Terms</a>
                  <span aria-hidden="true">•</span>
                  <a className="footer-credit-link" href="/refund">Refunds</a>
                </div>
                <div className="footer-year">© 2026 OpnixLabs</div>
              </div>
            </footer>
          </main>

          <div className="resize-handle hidden" id="rightResizeHandle" title="Drag to resize panel"></div>

          <aside className="right-panel hidden" id="rightPanel" aria-label="Now Playing Panel">
            <div className="right-panel-header">
              <div className="right-tabs" role="tablist">
                <button className="right-tab active" data-rtab="now" role="tab">Now Playing</button>
                <button className="right-tab" data-rtab="queue" role="tab">Queue</button>
                <button className="right-tab" data-rtab="lyrics" role="tab">Lyrics</button>
                <button className="right-tab" data-rtab="viz" role="tab">Visualizer</button>
              </div>
              <button className="icon-btn btn-xs" id="closeRightPanelBtn" title="Close panel" aria-label="Close panel">
                <CloseRoundedIcon sx={{ fontSize: 18 }} />
              </button>
            </div>
            <div className="right-scroll-host" data-os-scroll>
              <div className="right-panel-body" id="rightPanelBody"></div>
            </div>
          </aside>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav className="mobile-nav" aria-label="Mobile navigation">
          <button className="mobile-nav-btn active" data-mnav="home">
            <HomeRoundedIcon sx={{ fontSize: 22 }} />
            <span>Home</span>
          </button>
          <button className="mobile-nav-btn" data-mnav="local">
            <FolderOpenRoundedIcon sx={{ fontSize: 22 }} />
            <span>Folders</span>
          </button>
          <button className="mobile-nav-btn mobile-nav-scan-btn" data-mnav="scan" aria-label="Scan phone for all music">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"></path><path d="M17 3h2a2 2 0 0 1 2 2v2"></path><path d="M21 17v2a2 2 0 0 1-2 2h-2"></path><path d="M7 21H5a2 2 0 0 1-2-2v-2"></path><path d="M9 17V9l7-2v8"></path><circle cx="7.5" cy="17" r="1.5"></circle><circle cx="14.5" cy="15" r="1.5"></circle></svg>
            <span>Scan</span>
          </button>
          <button className="mobile-nav-btn" data-mnav="search">
            <SearchRoundedIcon sx={{ fontSize: 22 }} />
            <span>Search</span>
          </button>
          <button className="mobile-nav-btn" data-mnav="library">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
            <span>Library</span>
          </button>
        </nav>

        {/* Persistent Bottom Player Bar */}
        <div className="player-bar" id="playerBar" role="region" aria-label="Player Controls">
          <div className="player-left">
            <button className="player-art-btn" id="playerArtBtn" title="Expand Now Playing">
              <img id="playerCover" src="/image/img1.jpg" alt="Album cover" className="player-cover" />
              <span className="player-art-expand">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="18 15 12 9 6 15"></polyline></svg>
              </span>
            </button>
            <div className="player-track-meta">
              <button className="player-title" id="playerTitle">Bumble Bee</button>
              <button className="player-artist" id="playerArtist">Mika Tan</button>
            </div>
            <button className="icon-btn like-btn" id="playerLikeBtn" title="Save to Liked Songs (L)" aria-label="Like track">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
            </button>
            <button className="icon-btn hide-sm" id="playerAddPlBtn" title="Add to playlist" aria-label="Add to playlist">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
            </button>
          </div>

          <div className="player-center">
            <div className="player-controls">
              <button className="icon-btn ctrl-sm" id="shuffleBtn" title="Shuffle (S)" aria-label="Shuffle">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>
              </button>
              <button className="icon-btn" id="prevBtn" title="Previous (Shift+←)" aria-label="Previous track">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"></path></svg>
              </button>
              <button className="play-pause-main" id="playPauseBtn" title="Play / Pause (Space)" aria-label="Play or pause">
                <svg id="playIcon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
                <svg id="pauseIcon" className="hidden" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>
              </button>
              <button className="icon-btn" id="nextBtn" title="Next (Shift+→)" aria-label="Next track">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M16 6h2v12h-2zm-10 12l8.5-6L6 6z"></path></svg>
              </button>
              <button className="icon-btn ctrl-sm repeat-btn" id="repeatBtn" title="Repeat (R)" aria-label="Repeat mode">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
                <span className="repeat-one-badge hidden" id="repeatOneBadge">1</span>
              </button>
            </div>

            <div className="progress-row">
              <span className="time-label" id="currentTimeLabel">0:00</span>
              <div className="slider-track" id="seekBarWrap" role="slider" aria-label="Seek progress" tabIndex={0}>
                <div className="slider-fill" id="seekFill"></div>
                <div className="slider-thumb" id="seekThumb"></div>
                <div className="seek-tooltip hidden" id="seekTooltip">0:00</div>
              </div>
              <span className="time-label" id="durationLabel">2:48</span>
            </div>
          </div>

          <div className="player-right">
            <button className="icon-btn ctrl-sm hide-md" id="speedBtn" title="Playback speed" aria-label="Playback speed">
              <span className="speed-badge" id="speedBadge">1×</span>
            </button>
            <button className="icon-btn ctrl-sm" id="lyricsPanelBtn" title="Lyrics (Y)" aria-label="Lyrics">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
            </button>
            <button className="icon-btn ctrl-sm" id="queuePanelBtn" title="Queue (Q)" aria-label="Queue">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
            </button>
            <button className="icon-btn ctrl-sm hide-sm" id="vizPanelBtn" title="Audio Visualizer (V)" aria-label="Visualizer">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><line x1="4" y1="14" x2="4" y2="18"></line><line x1="8" y1="8" x2="8" y2="18"></line><line x1="12" y1="4" x2="12" y2="18"></line><line x1="16" y1="10" x2="16" y2="18"></line><line x1="20" y1="12" x2="20" y2="18"></line></svg>
            </button>
            <button className="icon-btn ctrl-sm hide-md" id="eqBtn" title="Equalizer (E)" aria-label="Equalizer">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>
            </button>
            <button className="icon-btn ctrl-sm hide-md sleep-btn" id="sleepTimerBtn" title="Sleep timer" aria-label="Sleep timer">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
              <span className="sleep-countdown hidden" id="sleepBadge"></span>
            </button>
            <div className="volume-wrap hide-sm">
              <button className="icon-btn ctrl-sm" id="muteBtn" title="Mute (M)" aria-label="Mute">
                <svg id="volHighIcon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
                <svg id="volMuteIcon" className="hidden" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>
              </button>
              <div className="slider-track volume-slider" id="volumeBarWrap" role="slider" aria-label="Volume" tabIndex={0}>
                <div className="slider-fill" id="volumeFill"></div>
                <div className="slider-thumb" id="volumeThumb"></div>
              </div>
              <button className="icon-btn ctrl-sm boost-btn" id="boostBtn" title="Volume Amplifier (up to 300%)" aria-label="Volume Amplifier">
                <span className="boost-badge" id="boostBadge">100%</span>
              </button>
            </div>
            <button className="icon-btn ctrl-sm hide-sm" id="fullscreenBtn" title="Open Mini Tab" aria-label="Open Mini Tab">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"></rect><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor"></rect></svg>
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Now Playing / Visualizer / Lyrics Overlay */}
      <div id="fullscreenOverlay" className="fs-overlay hidden" aria-hidden="true">
        <div className="fs-backdrop" id="fsBackdrop"></div>
        <canvas id="fsCanvas" className="fs-canvas"></canvas>
        <div className="fs-inner">
          <div className="fs-top">
            <div className="fs-playing-from">
              <span className="fs-label">PLAYING FROM</span>
              <span className="fs-context" id="fsContextLabel">Daily Mix 1</span>
            </div>
            <div className="fs-mode-pills">
              <button className="filter-pill active" data-fs-mode="art">Artwork</button>
              <button className="filter-pill" data-fs-mode="lyrics">Lyrics</button>
              <button className="filter-pill" data-fs-mode="viz">Visualizer</button>
            </div>
            <button className="circle-icon-btn" id="closeFullscreenBtn" title="Exit fullscreen (Esc)" aria-label="Exit fullscreen">
              <CloseRoundedIcon sx={{ fontSize: 20 }} />
            </button>
          </div>
          <div className="fs-stage" id="fsStage">
            <div className="fs-art-view" id="fsArtView">
              <img id="fsCover" src="/image/img1.jpg" alt="Cover art" className="fs-cover" />
              <div className="fs-meta">
                <h1 id="fsTitle">Bumble Bee</h1>
                <p id="fsArtist">Mika Tan</p>
              </div>
            </div>
            <div className="fs-lyrics-view hidden" id="fsLyricsView"></div>
            <div className="fs-viz-controls hidden" id="fsVizControls">
              <button className="filter-pill active" data-viz-style="bars">Bars</button>
              <button className="filter-pill" data-viz-style="wave">Mirror Wave</button>
              <button className="filter-pill" data-viz-style="circle">Radial</button>
              <button className="filter-pill" data-viz-style="particles">Orbital</button>
            </div>
          </div>
          <div className="fs-bottom">
            <div className="fs-progress-row">
              <span id="fsCurrentTime">0:00</span>
              <div className="slider-track fs-seek" id="fsSeekWrap">
                <div className="slider-fill" id="fsSeekFill"></div>
                <div className="slider-thumb" id="fsSeekThumb"></div>
              </div>
              <span id="fsDuration">2:48</span>
            </div>
            <div className="fs-controls">
              <button className="icon-btn" id="fsShuffleBtn" aria-label="Shuffle">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>
              </button>
              <button className="icon-btn" id="fsPrevBtn" aria-label="Previous">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"></path></svg>
              </button>
              <button className="play-pause-main fs-play-btn" id="fsPlayPauseBtn" aria-label="Play or pause">
                <svg id="fsPlayIcon" viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
                <svg id="fsPauseIcon" className="hidden" viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>
              </button>
              <button className="icon-btn" id="fsNextBtn" aria-label="Next">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M16 6h2v12h-2zm-10 12l8.5-6L6 6z"></path></svg>
              </button>
              <button className="icon-btn" id="fsRepeatBtn" aria-label="Repeat">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Popover: Notifications / Speed / Sleep */}
      <div id="popover" className="popover hidden" role="menu"></div>

      {/* Context Menu (Right-click on tracks) */}
      <div id="contextMenu" className="context-menu hidden" role="menu"></div>

      {/* Modal Container */}
      <div id="modalBackdrop" className="modal-backdrop hidden" aria-hidden="true">
        <div id="modalDialog" className="modal-dialog" role="dialog" aria-modal="true"></div>
      </div>

      {/* Toast Stack */}
      <div id="toastStack" className="toast-stack" aria-live="polite"></div>

      {/* Browser Extension Download Prompt & Always-on-Top Mini Deck Tab */}
      <ExtensionControls />
    </>
  );
}
