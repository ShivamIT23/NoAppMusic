/* ==========================================================================
   NoAppMusic — Local-First Offline Web Music Player
   Zero dependencies; full localStorage/IndexedDB persistence; offline SW
   ========================================================================== */

(function () {
  'use strict';

  if (window.__NOAPPMUSIC_BOOTED__) return;
  window.__NOAPPMUSIC_BOOTED__ = true;

  const DATA = window.SPOTIFY_DATA;
  const AUDIO_MOD = window.SPOTIFY_AUDIO;
  const STORAGE_KEY = 'noappmusic_state_v1';
  const LEGACY_STORAGE_KEY = 'spotify_clone_state_v1';

  // Inline SVG icons helper
  const ICONS = {
    play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>',
    playLg: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>',
    pause: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>',
    pauseLg: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>',
    heart: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>',
    more: '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
    trash: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
    verified: '<svg viewBox="0 0 24 24" width="16" height="16" fill="#3b82f6"><path d="M12 2l2.9 2.2 3.6-.1 1.2 3.4 3 2.1-1.1 3.5 1.1 3.5-3 2.1-1.2 3.4-3.6-.1L12 22l-2.9-2.2-3.6.1-1.2-3.4-3-2.1L2.4 13 1.3 9.5l3-2.1L5.5 4l3.6.1L12 2zm-1.2 13.7l5.4-5.4-1.4-1.4-4 4-1.9-1.9-1.4 1.4 3.3 3.3z"></path></svg>',
    clock: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline></svg>',
    folder: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
    eqBars: '<span class="eq-bars"><span></span><span></span><span></span></span>'
  };

  // Safe HTML escaping
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  function formatCount(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return Math.round(n / 1e3) + 'K';
    return String(n);
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString();
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function uid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 9);
  }

  // Default persisted state
  function getDefaultState() {
    return {
      likedIds: ['t-1', 't-2', 't-3', 't-4'],
      followedArtistIds: ['a-mika', 'a-neon', 'a-luna'],
      savedAlbumIds: ['al-midnight', 'al-rain', 'al-starlight'],
      playlists: clone(DATA.DEFAULT_PLAYLISTS),
      recentTrackIds: ['t-1', 't-2', 't-3', 't-4', 't-5', 't-6'],
      savedOnlineTracks: [], // Persisted online tracks that user liked/added to playlists
      savedLocalTracks: [], // Persisted metadata for local/folder tracks added to playlists or liked
      recentSearches: ['Bumble Bee', 'Synthwave', 'Rain', 'Luna Vega'],
      notifications: clone(DATA.NOTIFICATIONS),
      volume: 0.72,
      volumeBoost: 1, // 1.0 = 100%, up to 3.0 = 300%
      muted: false,
      shuffle: false,
      repeat: 'off', // 'off' | 'all' | 'one'
      playbackRate: 1,
      eqGains: [0, 0, 0, 0, 0],
      eqPreset: 'Flat',
      normalize: true,
      autoplay: true,
      extPromptEnabled: true,
      extPromptDismissed: false,
      miniTabEnabled: true,
      alwaysOnTopEnabled: true,
      extSyncEnabled: true,
      theme: 'dark', // 'dark' | 'light'
      accentColor: '#e84118',
      uiVersion: 3,
      sidebarCollapsed: false,
      libraryViewMode: 'list', // 'list' | 'grid'
      libraryFilter: 'all',
      librarySort: 'recents',
      vizStyle: 'bars', // 'bars' | 'wave' | 'circle' | 'particles'
      stats: {
        totalSeconds: 0,
        playCounts: { 't-1': 14, 't-2': 11, 't-3': 9, 't-4': 8, 't-5': 5 },
        genreSeconds: { Pop: 640, Electronic: 520, 'Lo-Fi': 430, Jazz: 220, Chill: 180 }
      }
    };
  }

  const BOOST_SESSION_KEY = 'noappmusic_volume_boost';

  function loadSessionBoost() {
    try {
      const n = Number(sessionStorage.getItem(BOOST_SESSION_KEY));
      return isFinite(n) && n >= 1 ? Math.min(3, n) : 1;
    } catch (e) {
      return 1;
    }
  }

  function loadState() {
    const sessionBoost = loadSessionBoost();
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) {
        const def = getDefaultState();
        def.volumeBoost = sessionBoost;
        return def;
      }
      const parsed = JSON.parse(raw);
      const merged = Object.assign(getDefaultState(), parsed, {
        stats: Object.assign(getDefaultState().stats, parsed.stats || {})
      });
      // Always use sessionStorage for volumeBoost (reset to 100% on new tabs/sessions)
      merged.volumeBoost = sessionBoost;
      if (parsed.uiVersion !== 3 && (!parsed.accentColor || ['#1ed760', '#ff5c35'].includes(parsed.accentColor.toLowerCase()))) {
        merged.accentColor = '#e84118';
      }
      merged.uiVersion = 3;
      return merged;
    } catch (e) {
      const def = getDefaultState();
      def.volumeBoost = sessionBoost;
      return def;
    }
  }

  const state = loadState();
  const localTracks = []; // In-session local audio files (Blob URLs cannot persist across reload)
  const localFolders = []; // Connected / detected computer folders
  const SCANNER = window.NOAPPMUSIC_SCANNER;
  const scannerConfig = SCANNER ? SCANNER.createScannerConfig() : {
    isMobile: false, dirConcurrency: 4, fileConcurrency: 8, metadataConcurrency: 2,
    maxPendingFiles: 128, sliceBudgetMs: 6, renderBatchMs: 240, progressBatchMs: 130,
    maxObjectUrls: 32, idbBulkSize: 250
  };
  const libraryIndex = SCANNER ? new SCANNER.MusicLibraryIndex() : null;
  const objectUrlLRU = SCANNER ? new SCANNER.ObjectUrlLRU(scannerConfig.maxObjectUrls) : null;
  const metadataWorker = SCANNER ? new SCANNER.MetadataWorkerClient() : null;
  const dirScanQueue = SCANNER ? new SCANNER.AsyncTaskQueue(scannerConfig.dirConcurrency, 0) : null;
  const metaScanQueue = SCANNER ? new SCANNER.AsyncTaskQueue(scannerConfig.metadataConcurrency, scannerConfig.maxPendingFiles) : null;
  const builtinTrackMap = new Map(DATA.TRACKS.map(t => [t.id, t]));
  const DEFAULT_LOCAL_COVER = DATA.LIKED_COVER;
  const folderCoverCache = new Map();
  let scanGenerationCounter = 0;
  let activePlayRequestToken = 0;
  const onlineTrendingTracks = []; // Live full-length free songs from Audius
  const onlineSearchTracks = []; // Live search results (Audius or iTunes)
  const onlineGenreCache = new Map(); // genre -> Array<track>
  const onlineTrackMap = new Map(); // id -> track object (fast lookup across all online sources)
  (state.savedOnlineTracks || []).forEach(t => { if (t && t.id) onlineTrackMap.set(t.id, t); });
  const savedLocalTrackMap = new Map(); // id -> track metadata fallback for persisted local/folder tracks
  (state.savedLocalTracks || []).forEach(t => { if (t && t.id) savedLocalTrackMap.set(t.id, t); });
  const audio = new AUDIO_MOD.SpotifyAudioEngine();
  audio.setVolume(state.volume);
  if (typeof audio.setVolumeBoost === 'function') {
    audio.setVolumeBoost(state.volumeBoost || 1);
  }
  audio.setMuted(state.muted);
  audio.setPlaybackRate(state.playbackRate);
  audio.setEQ(state.eqGains);
  audio.setNormalize(state.normalize);

  // Runtime (non-persisted) UI state
  const runtime = {
    currentTrackId: state.recentTrackIds[0] || 't-1',
    contextName: 'Daily Mix 1',
    contextTrackIds: DATA.DEFAULT_PLAYLISTS[0].trackIds.slice(),
    queueIndex: 0,
    userQueue: [], // Priority "Up Next" track IDs
    historyStack: [{ view: 'home' }],
    historyPos: 0,
    homeFilter: 'all', // 'all' | 'folders' | 'local' | 'online' | 'podcasts'
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    swState: 'idle', // 'idle' | 'ready' | 'error' | 'unsupported'
    swRegistration: null,
    searchQuery: '',
    rightPanelOpen: false,
    rightTab: 'now', // 'now' | 'queue' | 'lyrics' | 'viz'
    fullscreenOpen: false,
    fsMode: 'art', // 'art' | 'lyrics' | 'viz'
    playlistSort: { key: 'default', dir: 'asc' },
    playlistFilterText: '',
    activeTrackFilter: '',
    activeSubfolder: '__all__',
    serverMode: false,
    proxyMode: false,
    serverInfo: null,
    pickingFolder: false,
    onlineProvider: 'audius', // 'audius' (full length) | 'itunes' (30s preview)
    onlineTrendingState: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    onlineSearchState: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    onlineSearchTimer: null,
    onlineLastQuery: '',
    sleepTimerEnd: null, // timestamp ms or 'end-of-track'
    sleepIntervalId: null,
    dragPlaylistTrackIdx: null,
    vizRafId: null,
    lastStatTick: 0,
    lastAmbientColor: null,
    addSongsSearch: '',
    addSongsFilter: 'all',
    pendingPlaylistFileCallback: null,
    activeLyricIdx: -1,
    artistShowAll: false
  };

  function saveState() {
    try {
      const { volumeBoost, ...persisted } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch (e) {
      // Ignore quota errors
    }
  }

  // Catalog lookup helpers
  function allTracks() {
    const seen = new Set();
    const out = [];
    const push = t => {
      if (t && t.id && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    };
    onlineTrendingTracks.forEach(push);
    onlineSearchTracks.forEach(push);
    onlineTrackMap.forEach(push);
    localTracks.forEach(push);
    DATA.TRACKS.forEach(push);
    return out;
  }
  function getTrack(id) {
    if (!id) return null;
    return onlineTrackMap.get(id)
      || (libraryIndex ? libraryIndex.getTrackById(id) : localTracks.find(t => t.id === id))
      || savedLocalTrackMap.get(id)
      || builtinTrackMap.get(id)
      || null;
  }
  function rememberOnlineTrack(t) {
    if (!t || !t.provider) return;
    onlineTrackMap.set(t.id, t);
    if (!Array.isArray(state.savedOnlineTracks)) state.savedOnlineTracks = [];
    if (!state.savedOnlineTracks.some(x => x.id === t.id)) {
      state.savedOnlineTracks.unshift(t);
      if (state.savedOnlineTracks.length > 60) state.savedOnlineTracks.length = 60;
      saveState();
    }
  }
  function trackSourceKind(t) {
    if (!t) return 'builtin';
    if (t.provider) return 'online';
    if (t.folderId || t.isStreamed) return 'folder';
    if (t.localUrl || t.genre === 'Local' || t.isSavedLocal) return 'local';
    return 'builtin';
  }
  function trackSourceLabel(t) {
    const kind = trackSourceKind(t);
    if (kind === 'folder') return t.folderName ? t.folderName.slice(0, 14) : 'Folder';
    if (kind === 'local') return 'Local';
    if (kind === 'online') return t.provider === 'audius' ? 'Audius' : '30s';
    return 'Built-in';
  }
  function serializeTrackMeta(t) {
    if (!t) return null;
    const isBlob = typeof t.localUrl === 'string' && t.localUrl.startsWith('blob:');
    return {
      id: t.id,
      title: t.title,
      artistId: t.artistId || 'local',
      artistName: trackArtistName(t),
      albumId: t.albumId || 'local-al',
      albumName: trackAlbumName(t),
      folderId: t.folderId || null,
      folderName: t.folderName || null,
      subfolder: t.subfolder || 'Root',
      relativePath: t.relativePath || '',
      fileKey: t.fileKey || '',
      duration: t.duration || 180,
      plays: t.plays || 0,
      genre: t.genre || 'Local',
      explicit: !!t.explicit,
      color: t.color || '#10b981',
      cover: t.cover || DATA.LIKED_COVER,
      type: t.type || 'track',
      localUrl: isBlob ? '' : (t.localUrl || ''),
      isStreamed: !!t.isStreamed,
      isSavedLocal: true,
      lyrics: Array.isArray(t.lyrics) ? t.lyrics : []
    };
  }
  function rememberSavedTrack(t) {
    if (!t) return;
    if (t.provider) {
      rememberOnlineTrack(t);
      return;
    }
    const kind = trackSourceKind(t);
    if (kind === 'folder' || kind === 'local') {
      const meta = serializeTrackMeta(t);
      if (!meta) return;
      savedLocalTrackMap.set(meta.id, meta);
      if (!Array.isArray(state.savedLocalTracks)) state.savedLocalTracks = [];
      const existingIdx = state.savedLocalTracks.findIndex(x => x && x.id === meta.id);
      if (existingIdx >= 0) state.savedLocalTracks[existingIdx] = meta;
      else state.savedLocalTracks.unshift(meta);
      if (state.savedLocalTracks.length > 300) state.savedLocalTracks.length = 300;
      if (t.fileRef && typeof LocalTrackStore !== 'undefined') {
        LocalTrackStore.put({ id: t.id, file: t.fileRef, name: t.fileRef.name, type: t.fileRef.type });
      }
      saveState();
    }
  }
  function getArtist(id) {
    return DATA.ARTISTS.find(a => a.id === id) || { id: 'local', name: 'Local Artist', verified: false, monthlyListeners: 0, color: '#1ed760', cover: DATA.LIKED_COVER, bio: 'Imported from your device.' };
  }
  function getAlbum(id) {
    return DATA.ALBUMS.find(a => a.id === id) || { id: 'local-al', title: 'Local Files', artistId: 'local', year: 2026, type: 'Local', color: '#1ed760', cover: DATA.LIKED_COVER };
  }
  function getPlaylist(id) {
    return state.playlists.find(p => p.id === id) || null;
  }
  function getFolder(id) {
    if (!id) return null;
    return libraryIndex ? libraryIndex.getFolderById(id) : (localFolders.find(f => f.id === id) || null);
  }
  function trackArtistName(t) {
    if (t && t.artistName) return t.artistName;
    return getArtist(t ? t.artistId : 'local').name;
  }
  function trackAlbumName(t) {
    if (t && t.albumName) return t.albumName;
    return getAlbum(t ? t.albumId : 'local-al').title;
  }

  // Paired accent palette: rich tones on Light paper, lighter high-contrast shades in Dark mode
  const ACCENT_PAIRS = [
    { name: 'Vermilion', light: '#e84118', dark: '#ff7a59' },
    { name: 'Ink / Chalk', light: '#111111', dark: '#f2f1ed' },
    { name: 'Cobalt', light: '#0055ff', dark: '#60a5fa' },
    { name: 'Teal', light: '#0f766e', dark: '#2dd4bf' },
    { name: 'Amber', light: '#b45309', dark: '#fbbf24' },
    { name: 'Crimson', light: '#be123c', dark: '#fb7185' }
  ];

  function shadeHex(hex, factor) {
    const clean = String(hex || '#e84118').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#b82d0c';
    const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
    const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function mixHexWithWhite(hex, amount) {
    const clean = String(hex || '#e84118').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#ff7a59';
    const r = Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * amount);
    const g = Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * amount);
    const b = Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * amount);
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  }
  function resolveAccentForTheme(baseColor, isLight = state.theme === 'light') {
    const low = String(baseColor || '#e84118').toLowerCase();
    const pair = ACCENT_PAIRS.find(p => p.light.toLowerCase() === low || p.dark.toLowerCase() === low);
    if (pair) return isLight ? pair.light : pair.dark;
    // Fallback for any custom saved color: automatically lift it in dark mode
    return isLight ? low : mixHexWithWhite(low, 0.36);
  }
  function applyAccent(color) {
    const root = document.documentElement;
    const isLight = state.theme === 'light';
    const resolved = resolveAccentForTheme(color, isLight);
    const clean = resolved.replace('#', '');
    let ink = '#ffffff';
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if ((0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58) ink = '#0c0c0c';
    }
    root.style.setProperty('--accent', resolved);
    root.style.setProperty('--accent-hover', isLight ? shadeHex(resolved, 0.88) : mixHexWithWhite(resolved, 0.16));
    root.style.setProperty('--accent-ink', ink);
    root.style.setProperty('--accent-dim', resolved + '2e');
    root.style.setProperty('--accent-soft', resolved + '1f');
    root.style.setProperty('--accent-border', resolved + '66');
    root.style.setProperty('--accent-subtle', resolved + '12');
    root.style.setProperty('--accent-glow', `0 8px 28px ${resolved}48`);
    root.style.setProperty('--accent-text-light', shadeHex(resolved, 0.72));
  }
  function updateThemeUI() {
    const isLight = state.theme === 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isLight ? '#f5f4f0' : '#0c0c0c');
  }
  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    if (state.theme === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.removeAttribute('data-theme');
    }
    updateThemeUI();
    applyAccent(state.accentColor);
    const amb = document.getElementById('ambientBg');
    if (amb) {
      setAmbient(runtime.lastAmbientColor);
    }
  }
  function toggleTheme() {
    if (typeof window.__NOAPPMUSIC_TOGGLE_THEME__ === 'function') {
      window.__NOAPPMUSIC_TOGGLE_THEME__();
      return;
    }
    applyTheme(state.theme === 'light' ? 'dark' : 'light');
    saveState();
    if (currentRoute().view === 'settings') renderSettingsView();
  }
  window.addEventListener('noappmusic:theme-changed', e => {
    const next = e && e.detail && e.detail.theme === 'light' ? 'light' : 'dark';
    applyTheme(next);
    saveState();
    if (currentRoute().view === 'settings') renderSettingsView();
  });
  // Sync initial engine state with the ThemeScript class/attribute if already set
  if (document.documentElement.getAttribute('data-theme') === 'light') {
    state.theme = 'light';
  } else if (document.documentElement.classList.contains('dark')) {
    state.theme = 'dark';
  }
  applyAccent(state.accentColor);
  updateThemeUI();
  if (state.theme === 'light') {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.classList.add('dark');
    document.documentElement.removeAttribute('data-theme');
  }

  // Toast helper (capped at 3 visible toasts at once)
  function toast(msg, kind = '') {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    while (stack.children.length >= 3) {
      stack.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 220ms';
      setTimeout(() => el.remove(), 240);
    }, 2600);
  }

  // DOM References
  const $ = id => document.getElementById(id);
  const mainBody = $('mainBody');
  const mainContent = $('mainContent');
  const ambientBg = $('ambientBg');
  const sidebar = $('sidebar');
  const libraryList = $('libraryList');
  const rightPanel = $('rightPanel');
  const rightPanelBody = $('rightPanelBody');
  const rightResizeHandle = $('rightResizeHandle');
  const globalSearchInput = $('globalSearchInput');
  const searchClearBtn = $('searchClearBtn');
  const popoverEl = $('popover');
  const contextMenuEl = $('contextMenu');
  const modalBackdrop = $('modalBackdrop');
  const modalDialog = $('modalDialog');
  const fsOverlay = $('fullscreenOverlay');

  // Navigation / Router
  function currentRoute() {
    return runtime.historyStack[runtime.historyPos] || { view: 'home' };
  }

  function navigate(route, push = true) {
    if (push) {
      const cur = currentRoute();
      if (JSON.stringify(cur) === JSON.stringify(route)) {
        renderMainView();
        return;
      }
      runtime.historyStack = runtime.historyStack.slice(0, runtime.historyPos + 1);
      runtime.historyStack.push(route);
      runtime.historyPos = runtime.historyStack.length - 1;
    }
    if (runtime.playlistFilterText !== undefined) runtime.playlistFilterText = '';
    runtime.activeSubfolder = '__all__';
    runtime.artistShowAll = false;
    updateHistoryButtons();
    renderMainView();
    renderLibrary();
    updateNavHighlights();
    const mbVp = mainBody.querySelector(':scope > .os-viewport') || mainBody;
    mbVp.scrollTop = 0;
  }

  function updateHistoryButtons() {
    $('navBackBtn').disabled = runtime.historyPos <= 0;
    $('navForwardBtn').disabled = runtime.historyPos >= runtime.historyStack.length - 1;
  }

  function updateNavHighlights() {
    const r = currentRoute();
    $('homeNavBtn').classList.toggle('active', r.view === 'home');
    document.querySelectorAll('.mobile-nav-btn').forEach(btn => {
      const m = btn.dataset.mnav;
      btn.classList.toggle('active',
        (m === 'home' && r.view === 'home') ||
        (m === 'local' && r.view === 'local') ||
        (m === 'search' && r.view === 'search') ||
        (m === 'library' && r.view === 'library')
      );
    });
  }

  function updateOfflineStatusUI() {
    const pill = $('offlineStatusPill');
    const label = $('offlineStatusLabel');
    if (!pill || !label) return;
    pill.classList.remove('is-offline', 'is-local', 'is-ready');
    if (runtime.serverMode) {
      pill.classList.add('is-local');
      label.textContent = runtime.isOnline ? 'Local Disk' : 'Offline • Disk';
      pill.title = 'Direct disk streaming via local server — zero uploads, works offline';
    } else if (!runtime.isOnline) {
      pill.classList.add('is-offline');
      label.textContent = 'Offline Mode';
      pill.title = 'You are offline — local folders & built-in mixes continue playing';
    } else if (runtime.swState === 'ready') {
      pill.classList.add('is-ready');
      label.textContent = 'Offline Ready';
      pill.title = 'App shell cached for offline playback — open local folders anytime';
    } else {
      label.textContent = 'Local Mode';
      pill.title = 'Play music directly from local folders with zero uploads';
    }
  }

  function setAmbient(color) {
    const el = document.getElementById('ambientBg');
    if (!el) return;
    const c = color || state.accentColor;
    runtime.lastAmbientColor = c;
    el.style.background = `linear-gradient(180deg, ${c}22 0%, transparent 100%)`;
  }

  // Greeting by time of day
  function getGreeting() {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  // =========================================================================
  // Playback Controller
  // =========================================================================
  function resolveOnlineStreamUrl(track) {
    if (!track || track.provider !== 'audius') return track && track.streamUrl;
    const rawId = track.providerId || String(track.id || '').replace(/^aud-/, '');
    if (!rawId) return track.streamUrl;
    if (runtime.serverMode || runtime.proxyMode) {
      return `/api/online/stream/audius/${encodeURIComponent(rawId)}`;
    }
    return `${AUDIUS_PUBLIC_HOST}/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=${AUDIUS_APP_NAME}`;
  }

  async function ensureTrackPlayableUrl(track) {
    if (!track) return '';
    if (track.provider === 'audius') return resolveOnlineStreamUrl(track);
    if (track.localUrl && !track.localUrl.startsWith('blob:')) return track.localUrl;
    if (track.localUrl && track.localUrl.startsWith('blob:')) {
      if (objectUrlLRU) objectUrlLRU.pin(track.id);
      return track.localUrl;
    }
    const cachedUrl = objectUrlLRU ? objectUrlLRU.get(track.id) : null;
    if (cachedUrl) {
      track.localUrl = cachedUrl;
      if (objectUrlLRU) objectUrlLRU.pin(track.id);
      return cachedUrl;
    }
    // Lazy File resolution for handle-backed tracks discovered without calling getFile()
    let file = track.fileRef || null;
    if (!file && track.fileHandle && SCANNER) {
      file = await SCANNER.resolveTrackFile(track);
    }
    if (!file) return '';
    try {
      const url = URL.createObjectURL(file);
      if (objectUrlLRU) {
        objectUrlLRU.unpinAllExcept(track.id);
        objectUrlLRU.set(track.id, url, true);
      }
      track.localUrl = url;
      return url;
    } catch (e) {
      return '';
    }
  }

  function loadTrackById(id, options = {}) {
    const track = getTrack(id);
    if (!track) return;

    if (track.provider === 'audius') {
      track.streamUrl = resolveOnlineStreamUrl(track);
    }

    const reqToken = ++activePlayRequestToken;
    runtime.currentTrackId = track.id;
    if (options.contextTrackIds) {
      runtime.contextTrackIds = options.contextTrackIds.slice();
      runtime.queueIndex = Math.max(0, runtime.contextTrackIds.indexOf(track.id));
    }
    if (options.contextName) {
      runtime.contextName = options.contextName;
    }

    // Track recently played
    if (track.provider) rememberOnlineTrack(track);
    state.recentTrackIds = [track.id, ...state.recentTrackIds.filter(x => x !== track.id)].slice(0, 20);
    if (options.autoplay !== false) {
      state.stats.playCounts[track.id] = (state.stats.playCounts[track.id] || 0) + 1;
    }
    saveState();

    // If track needs lazy file resolution / object URL creation, resolve async with race-condition guard
    const needsLazyResolve = !track.provider && !track.streamUrl && !track.localUrl && (track.fileRef || track.fileHandle);
    if (needsLazyResolve) {
      updatePlayerUI();
      renderLibrary();
      highlightCurrentTrackRows();
      ensureTrackPlayableUrl(track).then(url => {
        if (reqToken !== activePlayRequestToken) return; // Superseded by a newer track switch
        if (!url) {
          toast(`Could not access "${track.title}". Reconnect its folder to play.`, 'danger');
          return;
        }
        audio.load(track, options.autoplay !== false);
        // Prioritize metadata extraction for the currently playing track
        if (metadataWorker && track.fileRef && !track._metaParsed) {
          scheduleTrackMetadata(track, 100);
        }
        runtime.activeLyricIdx = -1;
        updatePlayerUI();
        if (runtime.rightPanelOpen) renderRightPanel();
        if (runtime.fullscreenOpen) updateFullscreenMeta();
        highlightCurrentTrackRows();
      });
      return;
    }

    if (track.localUrl && objectUrlLRU) {
      objectUrlLRU.unpinAllExcept(track.id);
      objectUrlLRU.pin(track.id);
    }

    audio.load(track, options.autoplay !== false);
    if (metadataWorker && track.fileRef && !track._metaParsed && !track.provider) {
      scheduleTrackMetadata(track, 100);
    }
    runtime.activeLyricIdx = -1;
    updatePlayerUI();
    renderLibrary();
    if (runtime.rightPanelOpen) renderRightPanel();
    if (runtime.fullscreenOpen) updateFullscreenMeta();
    highlightCurrentTrackRows();
  }

  function togglePlayPause() {
    if (!audio.track) {
      loadTrackById(runtime.currentTrackId || 't-1', { autoplay: true });
      return;
    }
    if (audio.isPlaying) {
      audio.pause();
    } else {
      audio.play();
    }
    updatePlayerUI();
    highlightCurrentTrackRows();
  }

  function playContext(trackIds, startId, contextName) {
    if (!trackIds || !trackIds.length) {
      toast('No tracks to play yet');
      return;
    }
    let list = trackIds.filter(id => !!getTrack(id));
    if (!list.length) return;
    const chosen = startId && list.includes(startId) ? startId : list[0];
    if (state.shuffle) {
      const rest = list.filter(id => id !== chosen);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      list = [chosen, ...rest];
    }
    if (runtime.currentTrackId === chosen && audio.track) {
      togglePlayPause();
      return;
    }
    loadTrackById(chosen, { contextTrackIds: list, contextName: contextName || 'Queue', autoplay: true });
  }

  function nextTrack(fromAutoEnd = false) {
    if (fromAutoEnd && runtime.sleepTimerEnd === 'end-of-track') {
      clearSleepTimer();
      audio.pause();
      updatePlayerUI();
      toast('Sleep timer paused playback');
      return;
    }
    if (fromAutoEnd && state.repeat === 'one') {
      audio.seek(0);
      audio.play();
      updatePlayerUI();
      return;
    }
    if (runtime.userQueue.length > 0) {
      const nextId = runtime.userQueue.shift();
      loadTrackById(nextId, { autoplay: true });
      return;
    }
    const list = runtime.contextTrackIds.length ? runtime.contextTrackIds : allTracks().map(t => t.id);
    if (!list.length) return;

    let idx = list.indexOf(runtime.currentTrackId);
    if (idx === -1) idx = 0;

    if (idx + 1 < list.length) {
      loadTrackById(list[idx + 1], { autoplay: true });
    } else if (state.repeat === 'all' || (fromAutoEnd && state.autoplay)) {
      loadTrackById(list[0], { autoplay: true });
    } else {
      audio.pause();
      audio.seek(0);
      updatePlayerUI();
    }
  }

  function prevTrack() {
    if (audio.getCurrentTime() > 3) {
      audio.seek(0);
      updateProgressUI(0, audio.getDuration());
      return;
    }
    const list = runtime.contextTrackIds.length ? runtime.contextTrackIds : allTracks().map(t => t.id);
    if (!list.length) return;
    let idx = list.indexOf(runtime.currentTrackId);
    if (idx <= 0) idx = list.length;
    loadTrackById(list[idx - 1], { autoplay: true });
  }

  function toggleLike(trackId) {
    const t = getTrack(trackId);
    if (!t) return;
    const idx = state.likedIds.indexOf(trackId);
    if (idx >= 0) {
      state.likedIds.splice(idx, 1);
      toast(`Removed "${t.title}" from Liked Songs`);
    } else {
      rememberSavedTrack(t);
      state.likedIds.unshift(trackId);
      toast(`Added "${t.title}" to Liked Songs`, 'success');
    }
    saveState();
    updatePlayerUI();
    renderLibrary();
    const r = currentRoute();
    if (r.view === 'liked') renderMainView();
    else {
      document.querySelectorAll(`[data-like-id="${trackId}"]`).forEach(btn => {
        btn.classList.toggle('liked', state.likedIds.includes(trackId));
      });
    }
    if (runtime.rightPanelOpen && runtime.rightTab === 'now') renderRightPanel();
  }

  function toggleShuffle() {
    state.shuffle = !state.shuffle;
    if (state.shuffle && runtime.contextTrackIds.length > 1) {
      const cur = runtime.currentTrackId;
      const rest = runtime.contextTrackIds.filter(id => id !== cur);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      runtime.contextTrackIds = cur ? [cur, ...rest] : rest;
    }
    saveState();
    updatePlayerUI();
    if (runtime.rightPanelOpen && runtime.rightTab === 'queue') renderRightPanel();
    toast(state.shuffle ? 'Shuffle on' : 'Shuffle off');
  }

  function cycleRepeat() {
    const order = ['off', 'all', 'one'];
    state.repeat = order[(order.indexOf(state.repeat) + 1) % order.length];
    saveState();
    updatePlayerUI();
    toast(state.repeat === 'off' ? 'Repeat off' : state.repeat === 'all' ? 'Repeat context' : 'Repeat one track');
  }

  function addToQueue(trackId, playNext = false) {
    const t = getTrack(trackId);
    if (!t) return;
    if (playNext) {
      runtime.userQueue.unshift(trackId);
      toast(`"${t.title}" will play next`);
    } else {
      runtime.userQueue.push(trackId);
      toast(`Added "${t.title}" to queue`);
    }
    if (runtime.rightPanelOpen && runtime.rightTab === 'queue') renderRightPanel();
  }

  // Audio Engine Callbacks
  audio.onEnded = () => nextTrack(true);
  audio.onPlayStateChange = () => {
    updatePlayerUI();
    highlightCurrentTrackRows();
    const t = getTrack(runtime.currentTrackId);
    if (t) {
      syncMediaSession(t);
      updateMediaPositionState(audio.getCurrentTime(), audio.getDuration());
    }
  };
  audio.onError = track => {
    const title = track ? track.title : 'Audio file';
    toast(`Could not play "${title}" (format may not be supported by your browser)`, 'danger');
    audio.pause();
    updatePlayerUI();
  };
  // =========================================================================
  // Media Session API (Mobile Notification Shade & Lock-Screen Controls)
  // =========================================================================
  let lastMediaTrackKey = '';
  let lastMediaPosTick = 0;
  let mediaHandlersBound = false;

  function resolveMediaArtwork(coverUrl) {
    const fallback = [
      { src: `${location.origin}/image/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${location.origin}/image/icon-512.png`, sizes: '512x512', type: 'image/png' }
    ];
    if (!coverUrl) return fallback;
    const s = String(coverUrl);
    // Android/iOS notifications often ignore inline SVG data URLs
    if (s.startsWith('data:image/svg+xml')) return fallback;
    if (s.startsWith('blob:')) return fallback;
    try {
      const abs = new URL(s, location.origin).href;
      const mime = /\.png(\?|$)/i.test(abs) || s.startsWith('data:image/png') ? 'image/png'
        : (/\.webp(\?|$)/i.test(abs) || s.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg');
      return [
        { src: abs, sizes: '512x512', type: mime },
        ...fallback
      ];
    } catch (e) {
      return fallback;
    }
  }

  function bindMediaSessionHandlers() {
    if (mediaHandlersBound || !('mediaSession' in navigator)) return;
    mediaHandlersBound = true;
    const ms = navigator.mediaSession;
    const safeSet = (action, handler) => {
      try { ms.setActionHandler(action, handler); } catch (e) {}
    };
    safeSet('play', () => {
      if (!audio.isPlaying) togglePlayPause();
    });
    safeSet('pause', () => {
      if (audio.isPlaying) togglePlayPause();
    });
    safeSet('stop', () => {
      audio.pause();
      updatePlayerUI();
    });
    safeSet('previoustrack', () => prevTrack());
    safeSet('nexttrack', () => nextTrack(false));
    safeSet('seekbackward', details => {
      const offset = (details && details.seekOffset) || 10;
      const next = Math.max(0, audio.getCurrentTime() - offset);
      audio.seek(next);
      updateMediaPositionState(next, audio.getDuration());
    });
    safeSet('seekforward', details => {
      const offset = (details && details.seekOffset) || 10;
      const dur = audio.getDuration() || 0;
      const next = Math.min(dur, audio.getCurrentTime() + offset);
      audio.seek(next);
      updateMediaPositionState(next, dur);
    });
    safeSet('seekto', details => {
      if (!details || typeof details.seekTime !== 'number') return;
      audio.seek(details.seekTime);
      updateMediaPositionState(details.seekTime, audio.getDuration());
    });
  }

  function updateMediaPositionState(cur, dur) {
    if (!isFinite(dur) || dur <= 0) return;
    const pos = Math.max(0, Math.min(dur, Number(cur) || 0));
    const nativeBridge = getNativeBridge();
    if (nativeBridge && typeof nativeBridge.updatePlaybackPosition === 'function') {
      try {
        nativeBridge.updatePlaybackPosition(Boolean(audio.isPlaying), pos, dur);
      } catch (e) {}
    }
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: state.playbackRate || 1,
        position: pos
      });
    } catch (e) {}
  }

  function syncMediaSession(track) {
    const isPlaying = Boolean(audio.isPlaying);
    const nativeBridge = getNativeBridge();
    if (track && nativeBridge && typeof nativeBridge.updateNowPlaying === 'function') {
      try {
        nativeBridge.updateNowPlaying(
          track.title || 'NoAppMusic',
          trackArtistName(track) || 'Local Artist',
          trackAlbumName(track) || 'NoAppMusic',
          String(track.cover || ''),
          isPlaying,
          Number(audio.getCurrentTime()) || 0,
          Number(audio.getDuration()) || 0
        );
      } catch (e) {}
    }
    if (!('mediaSession' in navigator)) return;
    bindMediaSessionHandlers();
    const ms = navigator.mediaSession;
    try {
      ms.playbackState = isPlaying ? 'playing' : 'paused';
    } catch (e) {}
    if (!track || typeof MediaMetadata === 'undefined') return;
    const artist = trackArtistName(track);
    const album = trackAlbumName(track) || 'NoAppMusic';
    const key = `${track.id}|${track.title}|${artist}|${album}|${track.cover || ''}`;
    if (key === lastMediaTrackKey) return;
    lastMediaTrackKey = key;
    try {
      ms.metadata = new MediaMetadata({
        title: track.title || 'NoAppMusic',
        artist: artist || 'Local Artist',
        album,
        artwork: resolveMediaArtwork(track.cover)
      });
    } catch (e) {}
    updateMediaPositionState(audio.getCurrentTime(), audio.getDuration());
  }

  audio.onTimeUpdate = (cur, dur) => {
    const now = performance.now();
    if (!document.hidden) {
      updateProgressUI(cur, dur);
      syncLyricsHighlight(cur);
    }
    if (audio.isPlaying && now - lastMediaPosTick >= 1000) {
      lastMediaPosTick = now;
      updateMediaPositionState(cur, dur);
    }
    if (audio.isPlaying && now - runtime.lastStatTick >= 5000) {
      runtime.lastStatTick = now;
      state.stats.totalSeconds += 5;
      const t = getTrack(runtime.currentTrackId);
      if (t) {
        const g = t.genre || 'Other';
        state.stats.genreSeconds[g] = (state.stats.genreSeconds[g] || 0) + 5;
      }
      saveState();
    }
  };

  function updateProgressUI(cur, dur) {
    const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
    $('currentTimeLabel').textContent = formatTime(cur);
    $('durationLabel').textContent = formatTime(dur);
    $('seekFill').style.width = pct + '%';
    $('seekThumb').style.left = pct + '%';
    if (runtime.fullscreenOpen) {
      $('fsCurrentTime').textContent = formatTime(cur);
      $('fsDuration').textContent = formatTime(dur);
      $('fsSeekFill').style.width = pct + '%';
      $('fsSeekThumb').style.left = pct + '%';
    }
  }

  function updatePlayerUI() {
    const t = getTrack(runtime.currentTrackId);
    if (t) {
      const arName = trackArtistName(t);
      $('playerCover').src = t.cover;
      $('playerTitle').textContent = t.title;
      $('playerArtist').textContent = arName;
      $('durationLabel').textContent = formatTime(audio.track && audio.track.id === t.id ? audio.getDuration() : t.duration);
      const liked = state.likedIds.includes(t.id);
      $('playerLikeBtn').classList.toggle('liked', liked);
      document.title = (audio.isPlaying ? '▶ ' : '') + `${t.title} • ${arName} — NoAppMusic`;
      syncMediaSession(t);
    }

    $('playIcon').classList.toggle('hidden', audio.isPlaying);
    $('pauseIcon').classList.toggle('hidden', !audio.isPlaying);
    $('fsPlayIcon').classList.toggle('hidden', audio.isPlaying);
    $('fsPauseIcon').classList.toggle('hidden', !audio.isPlaying);

    $('shuffleBtn').classList.toggle('active', state.shuffle);
    $('fsShuffleBtn').classList.toggle('active', state.shuffle);
    $('repeatBtn').classList.toggle('active', state.repeat !== 'off');
    $('fsRepeatBtn').classList.toggle('active', state.repeat !== 'off');
    $('repeatOneBadge').classList.toggle('hidden', state.repeat !== 'one');

    $('speedBadge').textContent = state.playbackRate + '×';
    $('speedBtn').classList.toggle('active', state.playbackRate !== 1);

    const boostPct = Math.round((state.volumeBoost || 1) * 100);
    const boostBtn = $('boostBtn');
    const boostBadge = $('boostBadge');
    if (boostBadge) boostBadge.textContent = boostPct + '%';
    if (boostBtn) boostBtn.classList.toggle('active', boostPct > 100);

    const volPct = state.muted ? 0 : state.volume * 100;
    $('volumeFill').style.width = volPct + '%';
    $('volumeThumb').style.left = volPct + '%';
    $('volHighIcon').classList.toggle('hidden', state.muted || state.volume === 0);
    $('volMuteIcon').classList.toggle('hidden', !(state.muted || state.volume === 0));

    $('lyricsPanelBtn').classList.toggle('active', runtime.rightPanelOpen && runtime.rightTab === 'lyrics');
    $('queuePanelBtn').classList.toggle('active', runtime.rightPanelOpen && runtime.rightTab === 'queue');
    $('vizPanelBtn').classList.toggle('active', runtime.rightPanelOpen && runtime.rightTab === 'viz');
    $('eqBtn').classList.toggle('active', state.eqGains.some(g => g !== 0));
  }

  function highlightCurrentTrackRows() {
    document.querySelectorAll('.track-row, .compact-track-row').forEach(row => {
      const id = row.dataset.trackId;
      const isCur = id === runtime.currentTrackId;
      row.classList.toggle('is-current', isCur);
      const numEl = row.querySelector('.row-num-slot');
      if (numEl) {
        if (isCur && audio.isPlaying) {
          numEl.innerHTML = ICONS.eqBars;
        } else {
          numEl.innerHTML = `<span class="row-num">${esc(row.dataset.rowIdx || '')}</span>`;
        }
      }
    });
  }

  // =========================================================================
  // Notification UI
  // =========================================================================
  function updateNotifUI() {
    const unread = state.notifications.some(n => n.unread);
    $('notifDot').classList.toggle('hidden', !unread);
  }

  // =========================================================================
  // Left Sidebar Library
  // =========================================================================
  function renderLibrary() {
    sidebar.classList.toggle('collapsed', state.sidebarCollapsed);
    libraryList.classList.toggle('grid-mode', state.libraryViewMode === 'grid');

    document.querySelectorAll('#libraryFilterPills .filter-pill').forEach(p => {
      p.classList.toggle('active', p.dataset.libFilter === state.libraryFilter);
    });
    $('librarySortSelect').value = state.librarySort;

    const q = ($('librarySearchInput').value || '').trim().toLowerCase();
    const curRoute = currentRoute();
    const items = [];

    if (state.libraryFilter === 'all' || state.libraryFilter === 'folders') {
      const localCatCover = DATA.CATEGORIES.find(c => c.id === 'Local').cover;
      items.push({
        type: 'local',
        id: 'local',
        title: 'Local Folders',
        sub: localFolders.length
          ? `${localFolders.length} folder${localFolders.length > 1 ? 's' : ''} • ${localTracks.length} songs`
          : (localTracks.length ? `Library • ${localTracks.length} tracks` : 'Open computer folder'),
        creator: 'Device',
        cover: localCatCover,
        pinned: true,
        active: curRoute.view === 'local' && !curRoute.folderId
      });
      localFolders.forEach(f => {
        const subText = f.needsPermission
          ? 'Folder • Click to reconnect'
          : `Folder • ${f.trackIds.length} song${f.trackIds.length === 1 ? '' : 's'}`;
        items.push({
          type: 'folder',
          id: f.id,
          title: f.name,
          sub: subText,
          creator: 'Device',
          cover: f.cover || localCatCover,
          pinned: false,
          active: curRoute.view === 'local' && curRoute.folderId === f.id
        });
      });
    }

    if (state.libraryFilter === 'all' || state.libraryFilter === 'playlists') {
      items.push({
        type: 'liked',
        id: 'liked',
        title: 'Liked Songs',
        sub: `Playlist • ${state.likedIds.length} songs`,
        creator: 'You',
        cover: DATA.LIKED_COVER,
        pinned: true,
        active: curRoute.view === 'liked'
      });
      state.playlists.forEach(pl => {
        items.push({
          type: 'playlist',
          id: pl.id,
          title: pl.name,
          sub: `Playlist • ${pl.creator || 'You'} • ${pl.trackIds.length} songs`,
          creator: pl.creator || 'You',
          cover: pl.cover,
          pinned: !!pl.pinned,
          active: curRoute.view === 'playlist' && curRoute.id === pl.id
        });
      });
    }

    if (state.libraryFilter === 'all' || state.libraryFilter === 'artists') {
      state.followedArtistIds.forEach(aid => {
        const a = getArtist(aid);
        items.push({
          type: 'artist',
          id: a.id,
          title: a.name,
          sub: 'Artist',
          creator: a.name,
          cover: a.cover,
          round: true,
          pinned: false,
          active: curRoute.view === 'artist' && curRoute.id === a.id
        });
      });
    }

    if (state.libraryFilter === 'all' || state.libraryFilter === 'albums') {
      state.savedAlbumIds.forEach(alId => {
        const al = getAlbum(alId);
        const ar = getArtist(al.artistId);
        items.push({
          type: 'album',
          id: al.id,
          title: al.title,
          sub: `${al.type} • ${ar.name}`,
          creator: ar.name,
          cover: al.cover,
          pinned: false,
          active: curRoute.view === 'album' && curRoute.id === al.id
        });
      });
    }

    let filtered = q ? items.filter(it => it.title.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q)) : items;

    filtered.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (state.librarySort === 'alpha') return a.title.localeCompare(b.title);
      if (state.librarySort === 'creator') return a.creator.localeCompare(b.creator);
      return 0;
    });

    libraryList.innerHTML = filtered.map(it => `
      <button class="library-item ${it.active ? 'active' : ''}" data-lib-type="${esc(it.type)}" data-lib-id="${esc(it.id)}" role="listitem">
        <img src="${esc(it.cover)}" alt="" class="library-item-cover ${it.round ? 'round' : ''}">
        <div class="library-item-meta">
          <div class="library-item-title">${esc(it.title)}</div>
          <div class="library-item-sub">${it.pinned ? '<span class="pin-icon">📌</span>' : ''}${esc(it.sub)}</div>
        </div>
      </button>
    `).join('') || `<div class="empty-state" style="padding:20px 10px"><p>No matching library items</p></div>`;
  }

  // =========================================================================
  // Shared Card / Row Markup Builders
  // =========================================================================
  function renderMediaCard({ type, id, cover, title, sub, round = false, color = '' }) {
    return `
      <div class="media-card" data-open-type="${esc(type)}" data-open-id="${esc(id)}" data-hover-color="${esc(color)}">
        <div class="media-card-art-wrap ${round ? 'round' : ''}">
          <img src="${esc(cover)}" alt="${esc(title)}" class="media-card-art" loading="lazy">
          <button class="card-play-fab" data-quick-play-type="${esc(type)}" data-quick-play-id="${esc(id)}" title="Play ${esc(title)}" aria-label="Play ${esc(title)}">
            ${ICONS.playLg}
          </button>
        </div>
        <div class="media-card-title">${esc(title)}</div>
        <div class="media-card-sub">${esc(sub)}</div>
      </div>
    `;
  }

  function renderTrackTable(trackIds, opts = {}) {
    const {
      contextName = 'Songs',
      playlistId = null,
      showPlays = true,
      filterText = '',
      allowReorder = false
    } = opts;

    let tracks = trackIds.map(id => getTrack(id)).filter(Boolean);
    if (filterText) {
      const q = filterText.toLowerCase();
      tracks = tracks.filter(t =>
        t.title.toLowerCase().includes(q) ||
        trackArtistName(t).toLowerCase().includes(q) ||
        trackAlbumName(t).toLowerCase().includes(q) ||
        (t.relativePath || '').toLowerCase().includes(q)
      );
    }

    // Apply sort if not default
    if (runtime.playlistSort.key !== 'default' && !allowReorder) {
      const dir = runtime.playlistSort.dir === 'asc' ? 1 : -1;
      tracks.sort((a, b) => {
        if (runtime.playlistSort.key === 'title') return a.title.localeCompare(b.title) * dir;
        if (runtime.playlistSort.key === 'album') return trackAlbumName(a).localeCompare(trackAlbumName(b)) * dir;
        if (runtime.playlistSort.key === 'plays') return ((a.plays || 0) - (b.plays || 0)) * dir;
        if (runtime.playlistSort.key === 'duration') return ((a.duration || 0) - (b.duration || 0)) * dir;
        return 0;
      });
    }

    if (!tracks.length) {
      return `<div class="empty-state"><h3>No tracks here yet</h3><p>Add songs from below or drag-and-drop your local audio files onto the window.</p></div>`;
    }

    const head = `
      <div class="track-table-head">
        <div style="text-align:center">#</div>
        <button data-sort-key="title">Title</button>
        <button class="col-album" data-sort-key="album">Album</button>
        <button class="col-plays" data-sort-key="plays">${showPlays ? 'Plays' : 'Genre'}</button>
        <div></div>
        <button style="text-align:right;display:flex;justify-content:flex-end" data-sort-key="duration">${ICONS.clock}</button>
      </div>
    `;

    const totalMatches = tracks.length;
    const displayLimit = Math.max(200, Number(runtime.trackTableLimit) || 200);
    const visibleTracks = totalMatches > displayLimit ? tracks.slice(0, displayLimit) : tracks;
    const remainingCount = totalMatches - visibleTracks.length;

    const rows = visibleTracks.map((t, i) => {
      const ar = getArtist(t.artistId);
      const arName = trackArtistName(t);
      const al = getAlbum(t.albumId);
      const alName = trackAlbumName(t);
      const isCur = t.id === runtime.currentTrackId;
      const liked = state.likedIds.includes(t.id);
      return `
        <div class="track-row ${isCur ? 'is-current' : ''}"
             data-track-id="${esc(t.id)}"
             data-row-idx="${i + 1}"
             data-ctx-name="${esc(contextName)}"
             ${playlistId ? `data-playlist-id="${esc(playlistId)}"` : ''}
             ${allowReorder ? `draggable="true" data-drag-idx="${i}"` : ''}>
          <div class="track-idx">
            <span class="row-num-slot">${isCur && audio.isPlaying ? ICONS.eqBars : `<span class="row-num">${i + 1}</span>`}</span>
            <span class="row-play-icon">${ICONS.play}</span>
          </div>
          <div class="track-main">
            <img src="${esc(t.cover)}" alt="" class="track-thumb" loading="lazy" decoding="async">
            <div class="track-meta">
              <div class="track-name">${esc(t.title)}${t.provider ? `<span class="provider-badge ${esc(t.provider)}">${t.provider === 'audius' ? 'Audius' : '30s Preview'}</span>` : ''}</div>
              <div class="track-sub">
                ${t.explicit ? '<span class="explicit-tag">E</span>' : ''}
                <span data-artist-link="${esc(ar.id)}">${esc(arName)}</span>
              </div>
            </div>
          </div>
          <div class="track-album" data-album-link="${esc(al.id)}" title="${esc(t.relativePath || alName)}">${esc(alName)}</div>
          <div class="track-plays">${showPlays ? formatCount(t.plays || 0) : esc(t.subfolder && t.subfolder !== 'Root' ? t.subfolder : (t.genre || ''))}</div>
          <div>
            <button class="icon-btn btn-xs track-like-btn ${liked ? 'liked' : ''}" data-like-id="${esc(t.id)}" title="Like">
              ${ICONS.heart}
            </button>
          </div>
          <div class="track-dur-cell">
            <span>${formatTime(t.duration)}</span>
            <button class="icon-btn btn-xs track-more-btn" data-track-more="${esc(t.id)}" ${playlistId ? `data-track-pl="${esc(playlistId)}"` : ''} title="More options">
              ${ICONS.more}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const moreBtn = remainingCount > 0
      ? `<div style="display:flex;justify-content:center;padding:18px 0 6px"><button type="button" class="outline-pill-btn" data-load-more-tracks="1">Show more songs (${remainingCount.toLocaleString()} remaining of ${totalMatches.toLocaleString()})</button></div>`
      : '';

    return `<div class="track-table">${head}${rows}${moreBtn}</div>`;
  }

  // =========================================================================
  // Main Viewport Renderers
  // =========================================================================
  function renderMainView() {
    const r = currentRoute();
    if (r.view === 'home') renderHomeView();
    else if (r.view === 'search') renderSearchView();
    else if (r.view === 'library') renderLibraryPageView();
    else if (r.view === 'liked') renderLikedView();
    else if (r.view === 'local') renderLocalView(r.folderId || null);
    else if (r.view === 'playlist') renderPlaylistView(r.id);
    else if (r.view === 'album') renderAlbumView(r.id);
    else if (r.view === 'artist') renderArtistView(r.id);
    else if (r.view === 'genre') renderGenreView(r.id);
    else if (r.view === 'wrapped') renderWrappedView();
    else if (r.view === 'settings') renderSettingsView();
    else renderHomeView();
  }

  function renderHomeView() {
    setAmbient(state.accentColor);
    const localCatCover = DATA.CATEGORIES.find(c => c.id === 'Local').cover;
    const pills = `
      <div class="home-top-pills">
        <button class="filter-pill ${runtime.homeFilter === 'all' ? 'active' : ''}" data-home-filter="all">Local &amp; Offline</button>
        <button class="filter-pill ${runtime.homeFilter === 'folders' ? 'active' : ''}" data-home-filter="folders">Folders (${localFolders.length})</button>
        <button class="filter-pill ${runtime.homeFilter === 'local' ? 'active' : ''}" data-home-filter="local">All Songs (${localTracks.length})</button>
        <button class="filter-pill ${runtime.homeFilter === 'online' ? 'active' : ''}" data-home-filter="online">Online Discovery</button>
        <button class="filter-pill" data-open-type="wrapped" data-open-id="wrapped">Your Stats</button>
      </div>
    `;

    const modeBadge = runtime.serverMode
      ? '<span class="local-hero-eyebrow">Direct Disk Streaming • Zero Upload</span>'
      : (!runtime.isOnline
        ? '<span class="local-hero-eyebrow offline">Offline Mode Active</span>'
        : (runtime.swState === 'ready'
          ? '<span class="local-hero-eyebrow">Offline Ready • Works Without Internet</span>'
          : '<span class="local-hero-eyebrow">100% Local • Zero Uploads</span>'));

    const sc = runtime.siteContent || {};
    const heroCfg = sc.hero || {};
    const heroHeadline = heroCfg.headline ? esc(heroCfg.headline) : 'Play local music<br>files offline.';
    const heroSubtext = heroCfg.subtext
      ? esc(heroCfg.subtext)
      : (runtime.serverMode
          ? 'Pick a folder on your PC. Instant offline playback, zero uploads.'
          : 'Pick a folder on your phone or PC. Instant offline playback, zero uploads.');
    const heroPrimaryText = heroCfg.primaryButtonText ? esc(heroCfg.primaryButtonText) : 'Scan &amp; Play My Music';
    const heroSecondaryText = heroCfg.secondaryButtonText ? esc(heroCfg.secondaryButtonText) : 'Open Folder';
    const heroImageUrl = heroCfg.heroImageUrl ? esc(heroCfg.heroImageUrl) : '/image/hero.png';
    let heroPriceNote = 'Free forever locally · Cloud backup from <a href="/pricing">$4.99/mo</a>';
    if (heroCfg.priceNote) {
      const rawNote = String(heroCfg.priceNote);
      const rawHighlight = typeof heroCfg.priceHighlight === 'string' ? heroCfg.priceHighlight.trim() : '';
      if (rawHighlight) {
        const idx = rawNote.indexOf(rawHighlight);
        if (idx >= 0) {
          heroPriceNote =
            esc(rawNote.slice(0, idx)) +
            `<a href="/pricing">${esc(rawHighlight)}</a>` +
            esc(rawNote.slice(idx + rawHighlight.length));
        } else {
          heroPriceNote = `${esc(rawNote)} <a href="/pricing">${esc(rawHighlight)}</a>`;
        }
      } else {
        const priceMatch = rawNote.match(/([$₹€£]\s?\d+(?:\.\d{1,2})?(?:\s*\/\s*\w+)?)/);
        if (priceMatch && priceMatch.index !== undefined) {
          const matched = priceMatch[0];
          const idx = priceMatch.index;
          heroPriceNote =
            esc(rawNote.slice(0, idx)) +
            `<a href="/pricing">${esc(matched)}</a>` +
            esc(rawNote.slice(idx + matched.length));
        } else {
          heroPriceNote = esc(rawNote);
        }
      }
    }

    const heroHtml = `
      <section class="local-hero-card">
        <div class="local-hero-left">
          <h2>${heroHeadline}</h2>
          <p>${heroSubtext}</p>
          <div class="local-hero-actions">
            <button class="btn-primary" id="localAutoScanBtn">${heroPrimaryText}</button>
            ${localTracks.length
              ? `<button class="btn-secondary" data-quick-play-type="local" data-quick-play-id="local">Play All (${localTracks.length})</button>`
              : `<button class="btn-secondary" id="localOpenFolderBtn">${heroSecondaryText}</button>`
            }
          </div>
          <div class="local-hero-price-note">${heroPriceNote}</div>
        </div>
        <div class="local-hero-right">
          <img src="${heroImageUrl}" alt="NoAppMusic player preview" class="local-hero-photo" loading="eager">
        </div>
      </section>
    `;

    // Quick Access Grid prioritizes Local Files, Liked Songs, Connected Folders, then built-in mixes
    const quickItems = [
      { type: 'local', id: 'local', title: localTracks.length ? `Local Files (${localTracks.length})` : 'Local Folders', cover: localCatCover, color: '#15803d' },
      { type: 'liked', id: 'liked', title: 'Liked Songs', cover: DATA.LIKED_COVER, color: '#450af5' },
      ...localFolders.slice(0, 4).map(f => ({ type: 'folder', id: f.id, title: f.name, cover: f.cover || localCatCover, color: '#15803d' }))
    ];
    if (quickItems.length < 6) {
      const fillCount = 6 - quickItems.length;
      state.playlists.slice(0, fillCount).forEach(p => {
        quickItems.push({ type: 'playlist', id: p.id, title: p.name, cover: p.cover, color: p.color });
      });
    }
    const quickHtml = `
      <div class="quick-grid">
        ${quickItems.map(q => `
          <div class="quick-card" data-open-type="${esc(q.type)}" data-open-id="${esc(q.id)}" data-hover-color="${esc(q.color)}">
            <img src="${esc(q.cover)}" alt="">
            <div class="quick-card-title">${esc(q.title)}</div>
            <button class="quick-play-fab" data-quick-play-type="${esc(q.type)}" data-quick-play-id="${esc(q.id)}" aria-label="Play ${esc(q.title)}">${ICONS.play}</button>
          </div>
        `).join('')}
      </div>
    `;

    let bodyHtml = '';
    if (runtime.homeFilter === 'folders') {
      bodyHtml = localFolders.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2>Connected Local Folders (${localFolders.length})</h2>
            <button data-nav-view="local">Manage hub</button>
          </div>
          <div class="folder-grid">
            ${localFolders.map(f => renderFolderCardHtml(f, null)).join('')}
          </div>
        </section>
      ` : `
        <div class="local-dropzone">
          <div class="local-dropzone-icon">${ICONS.folder}</div>
          <h3>No music folders added yet</h3>
          <p>Choose your Music or Downloads folder to scan subfolders automatically and play offline with zero uploads.</p>
          <div class="local-dropzone-actions">
            <button class="btn-primary" id="localDropzoneFolderBtn">Open Music Folder</button>
            <button class="btn-secondary" id="localDropzoneFilesBtn">Add Audio Files</button>
          </div>
        </div>
      `;
    } else if (runtime.homeFilter === 'local') {
      bodyHtml = localTracks.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2>All Local Songs (${localTracks.length})</h2>
            <button data-nav-view="local">Browse by folder</button>
          </div>
          ${renderTrackTable(localTracks.map(t => t.id), { contextName: 'Local Files', showPlays: false })}
        </section>
      ` : `
        <div class="local-dropzone">
          <div class="local-dropzone-icon">${ICONS.folder}</div>
          <h3>Your local song library is empty</h3>
          <p>Add a folder or drag &amp; drop MP3, FLAC, WAV, M4A, OGG, AAC or OPUS files directly into NoAppMusic.</p>
          <div class="local-dropzone-actions">
            <button class="btn-primary" id="localDropzoneFolderBtn">Open Music Folder</button>
            <button class="btn-secondary" id="localDropzoneFilesBtn">Add Audio Files</button>
          </div>
        </div>
      `;
    } else if (runtime.homeFilter === 'online') {
      if (!runtime.isOnline) {
        bodyHtml = `
          <div class="offline-notice-card">
            <div>
              <strong>You're currently offline</strong>
              <span>Online discovery pauses automatically without internet. Your local folders and built-in offline mixes continue playing normally.</span>
            </div>
            <button class="btn-primary" data-home-filter="all">Go to Local Library</button>
          </div>
        `;
      } else {
        const onlineTracks = onlineTrendingTracks.slice(0, 12);
        bodyHtml = `
          <section class="section-block">
            <div class="section-head">
              <h2>${onlineTracks.length ? 'Optional Online Discovery (Audius)' : (runtime.onlineTrendingState === 'loading' ? 'Loading Online Tracks…' : 'Online Discovery (Audius)')}</h2>
              <button id="refreshTrendingBtn">${runtime.onlineTrendingState === 'loading' ? 'Loading…' : 'Refresh'}</button>
            </div>
            ${onlineTracks.length ? `
              <div class="card-grid">
                ${onlineTracks.map(t => renderMediaCard({
                  type: 'track',
                  id: t.id,
                  cover: t.cover,
                  title: t.title,
                  sub: `${trackArtistName(t)}${t.plays ? ` • ${formatCount(t.plays)} plays` : ''} • Free Stream`,
                  color: t.color
                })).join('')}
              </div>
            ` : `
              <div class="empty-state">
                <h3>${runtime.onlineTrendingState === 'loading' ? 'Fetching tracks from Audius…' : 'Online tracks unavailable right now'}</h3>
                <p>NoAppMusic works 100% offline with your local folders.</p>
                <button class="outline-pill-btn" id="refreshTrendingBtn">Try Again</button>
              </div>
            `}
          </section>
        `;
      }
    } else {
      const foldersHtml = localFolders.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2>Your Local Folders (${localFolders.length})</h2>
            <button data-nav-view="local">Open Local Hub</button>
          </div>
          <div class="folder-grid">
            ${localFolders.slice(0, 6).map(f => renderFolderCardHtml(f, null)).join('')}
          </div>
        </section>
      ` : '';

      const localSongsHtml = localTracks.length ? `
        <section class="section-block">
          <div class="section-head">
            <h2>From Your Local Folders</h2>
            <button data-home-filter="local">Show all (${localTracks.length})</button>
          </div>
          <div class="card-grid">
            ${localTracks.slice(0, 6).map(t => renderMediaCard({
              type: 'track', id: t.id, cover: t.cover, title: t.title, sub: `${trackArtistName(t)}${t.ext ? ` • ${t.ext}` : ''}`, color: t.color || '#15803d'
            })).join('')}
          </div>
        </section>
      ` : '';

      const madeForYou = state.playlists.filter(p => p.id !== 'pl-pods');
      const recentTracks = state.recentTrackIds.map(getTrack).filter(Boolean).slice(0, 6);
      const onlineDiscoveryHtml = (runtime.isOnline && onlineTrendingTracks.length) ? `
        <section class="section-block">
          <div class="section-head">
            <h2>Optional Online Discovery (Audius)</h2>
            <button data-home-filter="online">Explore</button>
          </div>
          <div class="card-grid">
            ${onlineTrendingTracks.slice(0, 6).map(t => renderMediaCard({
              type: 'track',
              id: t.id,
              cover: t.cover,
              title: t.title,
              sub: `${trackArtistName(t)}${t.plays ? ` • ${formatCount(t.plays)} plays` : ''} • Online`,
              color: t.color
            })).join('')}
          </div>
        </section>
      ` : '';

      bodyHtml = `
        ${foldersHtml}
        ${localSongsHtml}

        ${recentTracks.length ? `
          <section class="section-block">
            <div class="section-head"><h2>Recently Played</h2></div>
            <div class="card-grid">
              ${recentTracks.map(t => renderMediaCard({
                type: 'track', id: t.id, cover: t.cover, title: t.title, sub: trackArtistName(t), color: t.color
              })).join('')}
            </div>
          </section>
        ` : ''}

        <section class="section-block">
          <div class="section-head"><h2>Built-in Offline Mixes</h2><button data-nav-view="library">Show all</button></div>
          <div class="card-grid">
            ${madeForYou.map(p => renderMediaCard({
              type: 'playlist', id: p.id, cover: p.cover, title: p.name, sub: p.description || `${p.trackIds.length} songs`, color: p.color
            })).join('')}
          </div>
        </section>

        ${onlineDiscoveryHtml}
      `;
    }

    mainContent.innerHTML = `<div class="home-header-row"><h1 class="greeting-heading">${esc(getGreeting())}</h1>${pills}</div>${heroHtml}${quickHtml}${bodyHtml}`;
  }

  function renderSearchView() {
    setAmbient('#1d4ed8');
    const q = runtime.searchQuery.trim().toLowerCase();

    const providerBar = runtime.isOnline ? `
      <div class="search-provider-bar">
        <button class="filter-pill ${runtime.onlineProvider === 'audius' ? 'active' : ''}" data-online-provider="audius">Audius • Full Songs (Free)</button>
        <button class="filter-pill ${runtime.onlineProvider === 'itunes' ? 'active' : ''}" data-online-provider="itunes">iTunes • 30s Previews</button>
        <span class="online-status-pill ${runtime.onlineSearchState === 'ready' ? 'live' : ''}">
          ${runtime.onlineSearchState === 'loading'
            ? 'Searching online…'
            : (runtime.onlineSearchState === 'error'
              ? 'Online search unavailable — showing local matches'
              : (q ? `${onlineSearchTracks.length} online result${onlineSearchTracks.length === 1 ? '' : 's'}` : 'Local folders searched first • online optional'))
          }
        </span>
      </div>
    ` : `
      <div class="search-provider-bar">
        <span class="local-hero-eyebrow offline">Offline Search</span>
        <span class="online-status-pill">Searching your local folders, saved playlists &amp; built-in offline catalog</span>
      </div>
    `;

    if (!q) {
      const recents = state.recentSearches.length ? `
        <section class="section-block">
          <div class="section-head"><h2>Recent searches</h2><button id="clearRecentSearchesBtn">Clear</button></div>
          <div class="recent-chips">
            ${state.recentSearches.map(term => `<button class="recent-chip" data-search-term="${esc(term)}">${esc(term)}</button>`).join('')}
          </div>
        </section>
      ` : '';

      mainContent.innerHTML = `
        ${renderBackButton()}
        ${providerBar}
        ${recents}
        <section class="section-block">
          <div class="section-head"><h2>Browse all</h2></div>
          <div class="genre-grid">
            ${DATA.CATEGORIES.map(c => `
              <button class="genre-tile" style="background:${c.color}" data-open-type="genre" data-open-id="${esc(c.id)}">
                <h3>${esc(c.name)}</h3>
                <img src="${esc(c.cover)}" alt="">
              </button>
            `).join('')}
          </div>
        </section>
      `;
      return;
    }

    const localMatching = localTracks.filter(t =>
      t.title.toLowerCase().includes(q) ||
      trackArtistName(t).toLowerCase().includes(q) ||
      trackAlbumName(t).toLowerCase().includes(q) ||
      (t.relativePath || '').toLowerCase().includes(q)
    );
    const matchingFolders = localFolders.filter(f =>
      f.name.toLowerCase().includes(q) ||
      (f.dirPath || '').toLowerCase().includes(q)
    );
    const matchingTracks = [...localMatching, ...onlineSearchTracks];
    if (!localMatching.length && !onlineSearchTracks.length && runtime.onlineSearchState !== 'loading') {
      const fallbackMatches = DATA.TRACKS.filter(t =>
        t.title.toLowerCase().includes(q) ||
        getArtist(t.artistId).name.toLowerCase().includes(q) ||
        (t.genre || '').toLowerCase().includes(q) ||
        getAlbum(t.albumId).title.toLowerCase().includes(q)
      );
      matchingTracks.push(...fallbackMatches);
    }
    const matchingArtists = DATA.ARTISTS.filter(a => a.name.toLowerCase().includes(q));
    const matchingAlbums = DATA.ALBUMS.filter(al => al.title.toLowerCase().includes(q) || getArtist(al.artistId).name.toLowerCase().includes(q));
    const matchingPlaylists = state.playlists.filter(p => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q));

    if (!matchingTracks.length && !matchingArtists.length && !matchingAlbums.length && !matchingPlaylists.length) {
      mainContent.innerHTML = `
        ${renderBackButton()}
        ${providerBar}
        <div class="empty-state">
          <h3>${runtime.onlineSearchState === 'loading' ? `Searching ${runtime.onlineProvider === 'audius' ? 'Audius' : 'iTunes'} for "${esc(runtime.searchQuery)}"…` : `No results found for "${esc(runtime.searchQuery)}"`}</h3>
          <p>${runtime.onlineSearchState === 'loading' ? 'Fetching real tracks…' : 'Try switching between Audius (Full Songs) and iTunes (30s Previews), or check your internet connection.'}</p>
        </div>
      `;
      return;
    }

    const topIsArtist = matchingArtists.length && (!matchingTracks.length || matchingArtists[0].name.toLowerCase().startsWith(q));
    const topCard = topIsArtist ? (() => {
      const a = matchingArtists[0];
      return `
        <div class="top-result-card" data-open-type="artist" data-open-id="${esc(a.id)}">
          <img src="${esc(a.cover)}" alt="" class="round">
          <h3>${esc(a.name)}</h3>
          <span style="color:var(--text-secondary)">Artist</span>
          <button class="card-play-fab" data-quick-play-type="artist" data-quick-play-id="${esc(a.id)}">${ICONS.playLg}</button>
        </div>
      `;
    })() : (() => {
      const t = matchingTracks[0] || DATA.TRACKS[0];
      return `
        <div class="top-result-card" data-track-id="${esc(t.id)}">
          <img src="${esc(t.cover)}" alt="">
          <h3>${esc(t.title)}</h3>
          <span style="color:var(--text-secondary)">${esc(trackArtistName(t))}<span class="type-badge">${t.type === 'podcast' ? 'Podcast' : (t.localUrl ? 'Local' : 'Song')}</span></span>
          <button class="card-play-fab" data-quick-play-type="track" data-quick-play-id="${esc(t.id)}">${ICONS.playLg}</button>
        </div>
      `;
    })();

    const songsList = matchingTracks.slice(0, 5).map(t => `
      <div class="compact-track-row ${t.id === runtime.currentTrackId ? 'is-current' : ''}" data-track-id="${esc(t.id)}" data-ctx-name="Search">
        <img src="${esc(t.cover)}" alt="" class="track-thumb">
        <div class="track-meta">
          <div class="track-name">${esc(t.title)}${t.provider ? `<span class="provider-badge ${esc(t.provider)}">${t.provider === 'audius' ? 'Audius' : '30s'}</span>` : ''}</div>
          <div class="track-sub">${esc(trackArtistName(t))}</div>
        </div>
        <button class="icon-btn btn-xs track-like-btn ${state.likedIds.includes(t.id) ? 'liked' : ''}" data-like-id="${esc(t.id)}">${ICONS.heart}</button>
        <span class="compact-track-dur">${formatTime(t.duration)}</span>
      </div>
    `).join('') || '<p style="color:var(--text-secondary)">No matching songs</p>';

    mainContent.innerHTML = `
      ${renderBackButton()}
      ${providerBar}
      <div class="search-top-split">
        <div>
          <div class="section-head"><h2>Top result</h2></div>
          ${topCard}
        </div>
        <div>
          <div class="section-head"><h2>Songs</h2></div>
          ${songsList}
        </div>
      </div>

      ${matchingFolders.length ? `
        <section class="section-block">
          <div class="section-head"><h2>Matching Local Folders</h2></div>
          <div class="folder-grid">${matchingFolders.map(f => renderFolderCardHtml(f, null)).join('')}</div>
        </section>
      ` : ''}

      ${onlineSearchTracks.length > 5 ? `
        <section class="section-block">
          <div class="section-head"><h2>All ${runtime.onlineProvider === 'audius' ? 'Audius Full-Length' : 'iTunes 30s Preview'} Results</h2></div>
          ${renderTrackTable(onlineSearchTracks.map(t => t.id), { contextName: `Search: ${runtime.searchQuery}` })}
        </section>
      ` : ''}

      ${matchingArtists.length ? `
        <section class="section-block">
          <div class="section-head"><h2>Artists</h2></div>
          <div class="card-grid">${matchingArtists.map(a => renderMediaCard({ type: 'artist', id: a.id, cover: a.cover, title: a.name, sub: 'Artist', round: true, color: a.color })).join('')}</div>
        </section>
      ` : ''}

      ${matchingAlbums.length ? `
        <section class="section-block">
          <div class="section-head"><h2>Albums</h2></div>
          <div class="card-grid">${matchingAlbums.map(al => renderMediaCard({ type: 'album', id: al.id, cover: al.cover, title: al.title, sub: `${al.year} • ${getArtist(al.artistId).name}`, color: al.color })).join('')}</div>
        </section>
      ` : ''}

      ${matchingPlaylists.length ? `
        <section class="section-block">
          <div class="section-head"><h2>Playlists</h2></div>
          <div class="card-grid">${matchingPlaylists.map(p => renderMediaCard({ type: 'playlist', id: p.id, cover: p.cover, title: p.name, sub: p.description || `${p.trackIds.length} songs`, color: p.color })).join('')}</div>
        </section>
      ` : ''}
    `;
  }

  function renderLibraryPageView() {
    setAmbient(state.accentColor);
    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="section-head">
        <h1 class="greeting-heading" style="margin:0">Your Library</h1>
        <button class="btn-primary" id="libPageCreatePlBtn">+ New Playlist</button>
      </div>
      <section class="section-block">
        <div class="card-grid">
          ${renderMediaCard({ type: 'liked', id: 'liked', cover: DATA.LIKED_COVER, title: 'Liked Songs', sub: `${state.likedIds.length} saved songs`, color: '#450af5' })}
          ${renderMediaCard({ type: 'local', id: 'local', cover: DATA.CATEGORIES.find(c => c.id === 'Local').cover, title: 'Local Files', sub: localFolders.length ? `${localFolders.length} folders • ${localTracks.length} songs` : (localTracks.length ? `${localTracks.length} imported` : 'Open computer folder'), color: '#15803d' })}
          ${state.playlists.map(p => renderMediaCard({ type: 'playlist', id: p.id, cover: p.cover, title: p.name, sub: `${p.trackIds.length} songs`, color: p.color })).join('')}
        </div>
      </section>
      <section class="section-block">
        <div class="section-head"><h2>Followed Artists</h2></div>
        <div class="card-grid">
          ${state.followedArtistIds.map(getArtist).map(a => renderMediaCard({ type: 'artist', id: a.id, cover: a.cover, title: a.name, sub: 'Artist', round: true, color: a.color })).join('')}
        </div>
      </section>
    `;
  }

  function renderLikedView() {
    setAmbient('#450af5');
    const totalSec = state.likedIds.map(getTrack).filter(Boolean).reduce((s, t) => s + (t.duration || 0), 0);
    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="detail-hero">
        <img src="${esc(DATA.LIKED_COVER)}" alt="Liked Songs" class="detail-cover">
        <div class="detail-meta">
          <div class="detail-type">Playlist</div>
          <h1 class="detail-title">Liked Songs</h1>
          <div class="detail-stats">
            <span>You</span>
            <span>•</span>
            <span>${state.likedIds.length} songs</span>
            <span>•</span>
            <span>${Math.max(1, Math.round(totalSec / 60))} min</span>
          </div>
        </div>
      </div>
      <div class="detail-actions">
        <button class="hero-play-btn" data-quick-play-type="liked" data-quick-play-id="liked" title="Play Liked Songs">${ICONS.playLg}</button>
        <input class="detail-filter-input" id="detailFilterInput" placeholder="Filter in Liked Songs" value="${esc(runtime.playlistFilterText)}">
      </div>
      ${renderTrackTable(state.likedIds, { contextName: 'Liked Songs', filterText: runtime.playlistFilterText })}
    `;
  }

  function renderFolderCardHtml(folder, activeId) {
    const isServer = folder.source === 'server';
    const isLive = isServer || (folder.source === 'handle' && !folder.needsPermission);
    const badgeClass = folder.needsPermission ? 'reconnect' : (isLive ? 'live' : '');
    const badgeLabel = folder.needsPermission ? 'Reconnect' : (isServer ? 'On Disk' : (isLive ? 'Live Sync' : 'Session'));
    const subCount = (folder.subfolders || []).filter(s => s !== 'Root').length;
    const trackCount = folder.trackIds.length;
    const metaText = folder.needsPermission
      ? 'Click to grant access & scan songs'
      : `${trackCount} song${trackCount === 1 ? '' : 's'}${subCount ? ` • ${subCount} subfolder${subCount === 1 ? '' : 's'}` : ''}`;

    return `
      <div class="folder-card ${activeId === folder.id ? 'active' : ''}" data-open-folder="${esc(folder.id)}" ${folder.dirPath ? `title="${esc(folder.dirPath)}"` : ''}>
        <div class="folder-card-top">
          <div class="folder-icon-box">${ICONS.folder}</div>
          <span class="folder-status-badge ${badgeClass}">${badgeLabel}</span>
        </div>
        <div>
          <div class="folder-card-title" title="${esc(folder.dirPath || folder.name)}">${esc(folder.name)}</div>
          ${folder.dirPath && folder.dirPath !== folder.name
            ? `<div class="folder-card-sub" style="opacity:0.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(folder.dirPath)}">${esc(folder.dirPath)}</div>`
            : ''
          }
          <div class="folder-card-sub">${esc(metaText)}</div>
        </div>
        <div class="folder-card-actions">
          ${folder.needsPermission
            ? `<button class="folder-mini-btn play" data-reconnect-folder="${esc(folder.id)}">Reconnect</button>`
            : `<button class="folder-mini-btn play" data-play-folder="${esc(folder.id)}">Play</button>`
          }
          ${(isServer || (folder.source === 'handle' && !folder.needsPermission))
            ? `<button class="folder-mini-btn" data-rescan-folder="${esc(folder.id)}" title="Rescan folder for new songs">Rescan</button>`
            : ''
          }
          <button class="folder-mini-btn danger" data-remove-folder="${esc(folder.id)}" title="Remove folder from library">Remove</button>
        </div>
      </div>
    `;
  }

  function renderLocalView(folderId = null) {
    setAmbient('#15803d');
    const localCatCover = DATA.CATEGORIES.find(c => c.id === 'Local').cover;
    const activeFolder = folderId ? getFolder(folderId) : null;
    if (folderId && !activeFolder) {
      navigate({ view: 'local' }, false);
      return;
    }

    const baseTracks = activeFolder
      ? activeFolder.trackIds.map(getTrack).filter(Boolean)
      : localTracks;

    const looseCount = !activeFolder ? baseTracks.filter(t => !t.folderId).length : 0;
    const subfolderSet = new Set();
    baseTracks.forEach(t => {
      if (t.subfolder) subfolderSet.add(t.subfolder);
    });
    const subfolders = Array.from(subfolderSet).sort((a, b) => (a === 'Root' ? -1 : b === 'Root' ? 1 : a.localeCompare(b)));
    if (runtime.activeSubfolder !== '__all__' && runtime.activeSubfolder !== '__added__' && !subfolderSet.has(runtime.activeSubfolder)) {
      runtime.activeSubfolder = '__all__';
    }
    if (runtime.activeSubfolder === '__added__' && looseCount === 0) {
      runtime.activeSubfolder = '__all__';
    }

    const visibleIds = (runtime.activeSubfolder === '__all__'
      ? baseTracks
      : (runtime.activeSubfolder === '__added__'
        ? baseTracks.filter(t => !t.folderId)
        : baseTracks.filter(t => t.subfolder === runtime.activeSubfolder))
    ).map(t => t.id);

    const contextName = activeFolder
      ? (runtime.activeSubfolder !== '__all__' ? `${activeFolder.name} / ${runtime.activeSubfolder}` : activeFolder.name)
      : 'Local Files';

    const heroTitle = activeFolder ? activeFolder.name : 'Local Files';
    const heroType = activeFolder ? 'Local Folder' : 'Local Audio Library';
    const heroDesc = activeFolder
      ? (activeFolder.needsPermission
        ? 'Browser remembers this folder from a previous visit. Click Reconnect to scan and play songs.'
        : (activeFolder.dirPath
          ? `Path: ${activeFolder.dirPath} — zero upload, zero copying.`
          : `Detected from your device folder${subfolders.filter(s => s !== 'Root').length ? ` including ${subfolders.filter(s => s !== 'Root').length} subfolders` : ''}. Routed through the live 5-band Equalizer & Visualizer.`))
      : (runtime.serverMode
        ? 'Streaming directly from your computer folders — no upload popup, no copying, instant seek.'
        : 'Select a music folder on your computer to play songs locally (never uploaded to the internet) through the live 5-band Equalizer & Visualizer.');

    const modeBannerHtml = runtime.serverMode
      ? `<div class="server-mode-banner">
          <div class="server-mode-text"><strong>Direct Disk Streaming (No Upload)</strong> — Connected to local server. Songs stream directly from your hard drive with instant seeking.</div>
          <button class="folder-mini-btn" id="serverRescanAllBtn">Rescan All</button>
        </div>`
      : `<div class="server-mode-banner offline">
          <div class="server-mode-text"><strong>Browser Local Mode</strong> — Play songs directly from your device with zero uploads via <em>Open Folder</em> or drag-and-drop. (Optional: run <code>node server.js</code> locally for auto-detected PC folders.)</div>
        </div>`;

    const subfolderPillsHtml = (subfolders.length > 1 || (!activeFolder && looseCount > 0 && localFolders.length > 0)) ? `
      <div class="subfolder-pills">
        <button class="filter-pill ${runtime.activeSubfolder === '__all__' ? 'active' : ''}" data-subfolder-filter="__all__">All (${baseTracks.length})</button>
        ${(!activeFolder && looseCount > 0)
          ? `<button class="filter-pill ${runtime.activeSubfolder === '__added__' ? 'active' : ''}" data-subfolder-filter="__added__">Added Files (${looseCount})</button>`
          : ''
        }
        ${subfolders.map(sf => {
          const cnt = baseTracks.filter(t => t.subfolder === sf).length;
          return `<button class="filter-pill ${runtime.activeSubfolder === sf ? 'active' : ''}" data-subfolder-filter="${esc(sf)}">${esc(sf)} (${cnt})</button>`;
        }).join('')}
      </div>
    ` : '';

    const foldersSectionHtml = (!activeFolder && localFolders.length) ? `
      <section class="section-block" style="margin-bottom:22px">
        <div class="section-head">
          <h2>Detected Folders (${localFolders.length})</h2>
        </div>
        <div class="folder-grid">
          ${localFolders.map(f => renderFolderCardHtml(f, null)).join('')}
        </div>
      </section>
    ` : '';

    const dropzoneHtml = (!localFolders.length && !localTracks.length) ? `
      <div class="local-dropzone">
        <div class="local-dropzone-icon">${ICONS.folder}</div>
        <h3>Play Music Straight From Your Computer</h3>
        <p>Pick any folder (like Music or Downloads) to automatically detect songs across subfolders, or drag &amp; drop folders anywhere onto this window.</p>
        <div class="local-dropzone-actions">
          <button class="btn-primary" id="localAutoScanBtn">Scan Phone Music</button>
          <button class="btn-secondary" id="localDropzoneFolderBtn">Open Music Folder</button>
          <button class="btn-secondary" id="localDropzoneFilesBtn">Add Individual Files</button>
        </div>
        <div class="local-support-note">
          Supports MP3, WAV, OGG, M4A, FLAC, AAC, OPUS &amp; AMR • ${typeof window.showDirectoryPicker === 'function' ? 'Live folder sync & auto-rescan supported in this browser' : 'Tap Scan Phone Music to find all audio files'}
        </div>
      </div>
    ` : '';

    const needsReconnectBlock = (activeFolder && activeFolder.needsPermission) ? `
      <div class="local-dropzone">
        <div class="local-dropzone-icon">${ICONS.folder}</div>
        <h3>Reconnect "${esc(activeFolder.name)}"</h3>
        <p>For privacy, your browser asks you to confirm read access to this saved folder each session. Click below to restore all songs inside it.</p>
        <div class="local-dropzone-actions">
          <button class="btn-primary" data-reconnect-folder="${esc(activeFolder.id)}">Reconnect &amp; Scan Folder</button>
          <button class="btn-secondary" data-remove-folder="${esc(activeFolder.id)}">Remove Folder</button>
        </div>
      </div>
    ` : '';

    const totalSec = visibleIds.map(getTrack).filter(Boolean).reduce((s, t) => s + (t.duration || 0), 0);

    mainContent.innerHTML = `
      ${activeFolder
        ? `<button type="button" class="view-back-btn" data-back-local-hub="1" aria-label="Back to Local Files & Folders"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg><span>Back to Local Files &amp; Folders</span></button>`
        : renderBackButton()}
      ${modeBannerHtml}
      <div class="detail-hero">
        <img src="${esc(activeFolder && activeFolder.cover ? activeFolder.cover : localCatCover)}" alt="${esc(heroTitle)}" class="detail-cover">
        <div class="detail-meta">
          <div class="detail-type">${esc(heroType)}</div>
          <h1 class="detail-title">${esc(heroTitle)}</h1>
          <div class="detail-desc">${esc(heroDesc)}</div>
          <div class="detail-stats">
            ${activeFolder && activeFolder.needsPermission
              ? '<span>Permission required</span>'
              : `<span>${visibleIds.length} song${visibleIds.length === 1 ? '' : 's'}</span>${visibleIds.length ? `<span>•</span><span>${Math.max(1, Math.round(totalSec / 60))} min</span>` : ''}${!activeFolder && localFolders.length ? `<span>•</span><span>${localFolders.length} folder${localFolders.length === 1 ? '' : 's'}</span>` : ''}`
            }
          </div>
        </div>
      </div>
      <div class="detail-actions">
        ${activeFolder && activeFolder.needsPermission
          ? `<button class="btn-primary" data-reconnect-folder="${esc(activeFolder.id)}">Reconnect Folder</button>`
          : `<button class="hero-play-btn" ${activeFolder ? `data-play-folder="${esc(activeFolder.id)}"` : `data-quick-play-type="local" data-quick-play-id="local"`} title="Play all">${ICONS.playLg}</button>`
        }
        <button class="btn-primary" id="localOpenFolderBtn">${runtime.serverMode ? '+ Choose Folder' : '+ Open Folder'}</button>
        <button class="outline-pill-btn" id="localAutoScanBtn">Scan Phone Music</button>
        ${runtime.serverMode ? `<button class="outline-pill-btn" id="localBrowsePathBtn" title="Browse drives or paste a folder path">Browse Path…</button>` : ''}
        <button class="outline-pill-btn" id="localViewUploadBtn">+ Add Audio Files</button>
        ${visibleIds.length > 0
          ? `<button class="outline-pill-btn" data-save-as-playlist="local">+ Save as Playlist</button>`
          : ''
        }
        ${activeFolder && (activeFolder.source === 'server' || (activeFolder.source === 'handle' && !activeFolder.needsPermission))
          ? `<button class="outline-pill-btn" data-rescan-folder="${esc(activeFolder.id)}">Rescan</button>`
          : ''
        }
        ${activeFolder
          ? `<button class="outline-pill-btn" style="color:var(--danger);border-color:rgba(241,94,108,0.45)" data-remove-folder="${esc(activeFolder.id)}">Remove</button>`
          : ''
        }
        ${(visibleIds.length > 0 || runtime.playlistFilterText)
          ? `<input class="detail-filter-input" id="detailFilterInput" placeholder="Filter songs or folder..." value="${esc(runtime.playlistFilterText)}">`
          : ''
        }
      </div>
      ${foldersSectionHtml}
      ${needsReconnectBlock || dropzoneHtml || `
        ${subfolderPillsHtml}
        ${(!activeFolder && localTracks.length) ? `<div class="section-head" style="margin-top:4px"><h2>All Local Songs</h2></div>` : ''}
        ${renderTrackTable(visibleIds, { contextName, showPlays: false, filterText: runtime.playlistFilterText })}
      `}
    `;
  }

  function renderPlaylistView(id) {
    const pl = getPlaylist(id);
    if (!pl) {
      navigate({ view: 'home' });
      return;
    }
    setAmbient(pl.color || '#ff5c35');
    const tracks = pl.trackIds.map(getTrack).filter(Boolean);
    const totalSec = tracks.reduce((s, t) => s + (t.duration || 0), 0);
    const allCandidates = allTracks().filter(t => !pl.trackIds.includes(t.id));
    const addFilter = runtime.addSongsFilter || 'all';
    const addQuery = (runtime.addSongsSearch || '').trim().toLowerCase();
    const filteredCandidates = allCandidates.filter(t => {
      const kind = trackSourceKind(t);
      if (addFilter === 'folder' && kind !== 'folder') return false;
      if (addFilter === 'local' && kind !== 'local') return false;
      if (addFilter === 'builtin' && kind !== 'builtin') return false;
      if (!addQuery) return true;
      return t.title.toLowerCase().includes(addQuery)
        || trackArtistName(t).toLowerCase().includes(addQuery)
        || trackAlbumName(t).toLowerCase().includes(addQuery)
        || (t.folderName || '').toLowerCase().includes(addQuery);
    });

    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="detail-hero">
        <img src="${esc(pl.cover)}" alt="${esc(pl.name)}" class="detail-cover">
        <div class="detail-meta">
          <div class="detail-type">Playlist ${pl.pinned ? '• Pinned' : ''}</div>
          <h1 class="detail-title">${esc(pl.name)}</h1>
          ${pl.description ? `<div class="detail-desc">${esc(pl.description)}</div>` : ''}
          <div class="detail-stats">
            <span>${esc(pl.creator || 'You')}</span>
            <span>•</span>
            <span>${tracks.length} songs</span>
            <span>•</span>
            <span>${Math.max(0, Math.round(totalSec / 60))} min</span>
          </div>
        </div>
      </div>
      <div class="detail-actions">
        <button class="hero-play-btn" data-quick-play-type="playlist" data-quick-play-id="${esc(pl.id)}" title="Play playlist">${ICONS.playLg}</button>
        <button class="btn-primary" data-pl-add-files="${esc(pl.id)}" title="Select one or more audio files from your computer">+ Add Audio Files</button>
        <button class="outline-pill-btn ${pl.pinned ? 'active' : ''}" data-pin-pl="${esc(pl.id)}">${pl.pinned ? 'Pinned' : 'Pin'}</button>
        <button class="outline-pill-btn" data-edit-pl="${esc(pl.id)}">Edit</button>
        <button class="outline-pill-btn" data-export-pl="${esc(pl.id)}">Save JSON</button>
        <button class="outline-pill-btn" data-export-m3u="${esc(pl.id)}">Save .m3u</button>
        <button class="outline-pill-btn" data-dup-pl="${esc(pl.id)}">Duplicate</button>
        <button class="outline-pill-btn" style="color:var(--danger);border-color:rgba(241,94,108,0.45)" data-del-pl="${esc(pl.id)}">Delete</button>
        <input class="detail-filter-input" id="detailFilterInput" placeholder="Filter songs..." value="${esc(runtime.playlistFilterText)}">
      </div>
      ${tracks.length > 0 ? `<p style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px">Tip: Drag &amp; drop rows to reorder this playlist, or right-click any song for more actions.</p>` : ''}
      ${renderTrackTable(pl.trackIds, {
        contextName: pl.name,
        playlistId: pl.id,
        filterText: runtime.playlistFilterText,
        allowReorder: !runtime.playlistFilterText && runtime.playlistSort.key === 'default'
      })}
      <div class="add-songs-box">
        <h3>Add songs from local files or opened folders</h3>
        <div class="add-songs-toolbar">
          <input class="detail-filter-input" id="addSongsSearchInput" placeholder="Search songs, artists, or folders..." value="${esc(runtime.addSongsSearch || '')}">
          <button class="filter-pill ${addFilter === 'all' ? 'active' : ''}" data-add-songs-filter="all">All (${allCandidates.length})</button>
          <button class="filter-pill ${addFilter === 'folder' ? 'active' : ''}" data-add-songs-filter="folder">Opened Folders</button>
          <button class="filter-pill ${addFilter === 'local' ? 'active' : ''}" data-add-songs-filter="local">Added Files</button>
          <button class="filter-pill ${addFilter === 'builtin' ? 'active' : ''}" data-add-songs-filter="builtin">Built-in</button>
        </div>
        ${filteredCandidates.slice(0, 24).map(t => {
          const kind = trackSourceKind(t);
          return `
          <div class="compact-track-row" data-track-id="${esc(t.id)}">
            <img src="${esc(t.cover)}" alt="" class="track-thumb" loading="lazy" decoding="async">
            <div class="track-meta">
              <div class="track-name">${esc(t.title)}<span class="source-badge ${kind === 'builtin' ? 'builtin' : ''}">${esc(trackSourceLabel(t))}</span></div>
              <div class="track-sub">${esc(trackArtistName(t))} • ${esc(trackAlbumName(t))}</div>
            </div>
            <button class="outline-pill-btn" data-add-to-pl="${esc(pl.id)}" data-add-track="${esc(t.id)}">Add</button>
          </div>
        `;
        }).join('') || '<p style="color:var(--text-secondary)">No matching songs found — try another filter or click <strong>+ Add Audio Files</strong> above.</p>'}
      </div>
    `;
  }

  function renderAlbumView(id) {
    const al = getAlbum(id);
    const ar = getArtist(al.artistId);
    const trackIds = DATA.TRACKS.filter(t => t.albumId === al.id).map(t => t.id);
    const saved = state.savedAlbumIds.includes(al.id);
    const totalSec = trackIds.map(getTrack).filter(Boolean).reduce((s, t) => s + (t.duration || 0), 0);
    setAmbient(al.color || '#ff5c35');

    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="detail-hero">
        <img src="${esc(al.cover)}" alt="${esc(al.title)}" class="detail-cover">
        <div class="detail-meta">
          <div class="detail-type">${esc(al.type)}</div>
          <h1 class="detail-title">${esc(al.title)}</h1>
          <div class="detail-stats">
            <button style="font-weight:800" data-artist-link="${esc(ar.id)}">${esc(ar.name)}</button>
            <span>•</span>
            <span>${al.year}</span>
            <span>•</span>
            <span>${trackIds.length} songs</span>
            <span>•</span>
            <span>${Math.max(1, Math.round(totalSec / 60))} min</span>
          </div>
        </div>
      </div>
      <div class="detail-actions">
        <button class="hero-play-btn" data-quick-play-type="album" data-quick-play-id="${esc(al.id)}">${ICONS.playLg}</button>
        <button class="outline-pill-btn ${saved ? 'active' : ''}" data-save-album="${esc(al.id)}">${saved ? 'Saved in Library' : 'Save Album'}</button>
      </div>
      ${renderTrackTable(trackIds, { contextName: al.title })}
    `;
  }

  function renderArtistView(id) {
    const a = getArtist(id);
    const tracks = DATA.TRACKS.filter(t => t.artistId === a.id);
    const albums = DATA.ALBUMS.filter(al => al.artistId === a.id);
    const following = state.followedArtistIds.includes(a.id);
    setAmbient(a.color || '#ff5c35');

    const shownTracks = runtime.artistShowAll ? tracks : tracks.slice(0, 5);

    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="detail-hero">
        <img src="${esc(a.cover)}" alt="${esc(a.name)}" class="detail-cover round">
        <div class="detail-meta">
          <div class="detail-type">
            ${a.verified ? `<span class="verified-badge">${ICONS.verified} Verified Artist</span>` : 'Artist'}
          </div>
          <h1 class="detail-title">${esc(a.name)}</h1>
          <div class="detail-stats"><span>${formatNumber(a.monthlyListeners)} monthly listeners</span></div>
        </div>
      </div>
      <div class="detail-actions">
        <button class="hero-play-btn" data-quick-play-type="artist" data-quick-play-id="${esc(a.id)}">${ICONS.playLg}</button>
        <button class="outline-pill-btn ${following ? 'active' : ''}" data-follow-artist="${esc(a.id)}">${following ? 'Following' : 'Follow'}</button>
      </div>
      <section class="section-block">
        <div class="section-head"><h2>Popular</h2></div>
        ${renderTrackTable(shownTracks.map(t => t.id), { contextName: a.name })}
        ${tracks.length > 5 ? `<button class="outline-pill-btn" style="margin-top:12px" id="toggleArtistMoreBtn">${runtime.artistShowAll ? 'Show less' : 'Show more'}</button>` : ''}
      </section>
      ${albums.length ? `
        <section class="section-block">
          <div class="section-head"><h2>Discography</h2></div>
          <div class="card-grid">${albums.map(al => renderMediaCard({ type: 'album', id: al.id, cover: al.cover, title: al.title, sub: `${al.year} • ${al.type}`, color: al.color })).join('')}</div>
        </section>
      ` : ''}
      <section class="section-block">
        <div class="section-head"><h2>About</h2></div>
        <div class="np-card" style="max-width:680px">
          <p style="font-size:14.5px;color:var(--text-primary);margin-bottom:8px">${formatNumber(a.monthlyListeners)} monthly listeners</p>
          <p style="font-size:14px">${esc(a.bio)}</p>
        </div>
      </section>
    `;
  }

  const AUDIUS_GENRE_MAP = {
    Pop: 'Pop',
    Electronic: 'Electronic',
    'Lo-Fi': 'Lo-Fi',
    Chill: 'Ambient',
    Focus: 'Ambient',
    Jazz: 'Jazz',
    Workout: 'Electronic',
    Indie: 'Alternative',
    Gaming: 'Electronic',
    Classical: 'Classical'
  };

  function renderGenreView(genreId) {
    const cat = DATA.CATEGORIES.find(c => c.id === genreId) || { id: genreId, name: genreId, color: '#ff5c35' };
    if (genreId === 'Local') {
      renderLocalView();
      return;
    }
    setAmbient(cat.color);
    const audGenre = AUDIUS_GENRE_MAP[genreId] || '';
    const cached = audGenre ? onlineGenreCache.get(audGenre) : null;
    if (audGenre && !cached) {
      loadOnlineGenre(audGenre, genreId);
    }
    const tracks = (cached && cached.length)
      ? cached
      : DATA.TRACKS.filter(t => t.genre === genreId || (genreId === 'Podcasts' && t.type === 'podcast'));
    const label = cached && cached.length ? `${tracks.length} free full-length songs from Audius` : (audGenre ? 'Loading real tracks from Audius…' : `${tracks.length} playable tracks`);

    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="detail-hero" style="padding-top:12px">
        <div class="detail-meta">
          <div class="detail-type">Genre</div>
          <h1 class="detail-title">${esc(cat.name)}</h1>
          <div class="detail-stats"><span>${esc(label)}</span></div>
        </div>
      </div>
      <div class="detail-actions">
        <button class="hero-play-btn" data-quick-play-type="genre" data-quick-play-id="${esc(genreId)}">${ICONS.playLg}</button>
      </div>
      ${renderTrackTable(tracks.map(t => t.id), { contextName: cat.name })}
    `;
  }

  function renderBackButton(label = 'Back') {
    return `
      <button type="button" class="view-back-btn" data-nav-back="1" aria-label="Go back">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
        <span>${esc(label)}</span>
      </button>
    `;
  }

  function renderWrappedView() {
    setAmbient('#7c3aed');
    const minutes = Math.max(1, Math.round(state.stats.totalSeconds / 60));
    const topTracks = Object.entries(state.stats.playCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, cnt]) => ({ track: getTrack(id), cnt }))
      .filter(x => x.track);
    const genres = Object.entries(state.stats.genreSeconds).sort((a, b) => b[1] - a[1]);
    const maxG = Math.max(1, ...genres.map(g => g[1]));

    mainContent.innerHTML = `
      ${renderBackButton()}
      <div class="detail-hero" style="padding-top:12px">
        <div class="detail-meta">
          <div class="detail-type">Listening Insights</div>
          <h1 class="detail-title">Your Mini Wrapped</h1>
          <div class="detail-desc">Live listening statistics tracked locally in your browser.</div>
        </div>
      </div>
      <div class="stats-hero-grid">
        <div class="stat-card"><div class="stat-value">${minutes}</div><div class="stat-label">Minutes Listened</div></div>
        <div class="stat-card"><div class="stat-value">${state.likedIds.length}</div><div class="stat-label">Liked Songs</div></div>
        <div class="stat-card"><div class="stat-value">${state.playlists.length}</div><div class="stat-label">Playlists</div></div>
        <div class="stat-card"><div class="stat-value">${state.followedArtistIds.length}</div><div class="stat-label">Followed Artists</div></div>
      </div>
      <section class="section-block">
        <div class="section-head"><h2>Top Genres</h2></div>
        <div class="settings-group">
          ${genres.map(([name, sec]) => `
            <div class="genre-bar-row">
              <div class="genre-bar-name">${esc(name)}</div>
              <div class="genre-bar-track"><div class="genre-bar-fill" style="width:${Math.round((sec / maxG) * 100)}%"></div></div>
              <div style="width:52px;text-align:right;font-size:12px;color:var(--text-secondary)">${Math.max(1, Math.round(sec / 60))}m</div>
            </div>
          `).join('')}
        </div>
      </section>
      <section class="section-block">
        <div class="section-head"><h2>Most Played Tracks</h2></div>
        ${renderTrackTable(topTracks.map(x => x.track.id), { contextName: 'Top Tracks' })}
      </section>
    `;
  }

  function renderSettingsView() {
    setAmbient('#334155');
    const isLight = state.theme === 'light';
    const activeLow = String(state.accentColor || '#e84118').toLowerCase();
    const swStatusText = runtime.swState === 'ready'
      ? 'Cached & ready for offline launch'
      : (runtime.swState === 'unsupported'
        ? 'Unavailable (open via http:// or https:// to enable offline caching)'
        : (runtime.swState === 'error' ? 'Cache setup failed' : 'Initializing offline cache…'));
    mainContent.innerHTML = `
      ${renderBackButton()}
      <h1 class="greeting-heading">Offline &amp; Settings</h1>
      <div class="settings-group">
        <div class="settings-row">
          <div><h4>Offline App Shell</h4><p>${esc(swStatusText)} • Network: <strong>${runtime.isOnline ? 'Online' : 'Offline'}</strong></p></div>
          <button class="outline-pill-btn" id="settingsRefreshCacheBtn">Refresh Cache</button>
        </div>
        <div class="settings-row">
          <div><h4>Local Folders Library</h4><p><strong>${localFolders.length}</strong> folder${localFolders.length === 1 ? '' : 's'} connected • <strong>${localTracks.length}</strong> local song${localTracks.length === 1 ? '' : 's'} indexed (never uploaded)</p></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-primary" id="localOpenFolderBtn">Open Folder</button>
            ${runtime.serverMode ? `<button class="outline-pill-btn" id="serverRescanAllBtn">Rescan All</button>` : ''}
          </div>
        </div>
      </div>
      <div class="settings-group">
        <div class="settings-row">
          <div><h4>Appearance (Black / White Theme)</h4><p>Currently using <strong>${state.theme === 'light' ? 'White (Light)' : 'Black (Dark)'}</strong> theme</p></div>
          <button class="toggle-switch ${state.theme === 'light' ? 'on' : ''}" id="toggleThemeBtn" aria-label="Toggle white theme"></button>
        </div>
        <div class="settings-row">
          <div><h4>Accent Theme Color</h4><p>Automatically shows ${isLight ? 'rich editorial tones in light mode' : 'lighter, high-contrast shades in dark mode'}</p></div>
          <div style="display:flex;gap:9px;align-items:center">
            ${ACCENT_PAIRS.map(p => {
              const displayHex = isLight ? p.light : p.dark;
              const isSelected = activeLow === p.light.toLowerCase() || activeLow === p.dark.toLowerCase();
              return `<button type="button" data-set-accent="${p.light}" title="${esc(p.name)}" aria-label="${esc(p.name)} accent color" style="width:26px;height:26px;border-radius:50%;background:${displayHex};border:2px solid ${isSelected ? 'var(--text-primary)' : 'var(--rule-strong)'};box-shadow:${isSelected ? '0 0 0 2px var(--bg-black), 0 0 0 4px var(--text-primary)' : 'none'}"></button>`;
            }).join('')}
          </div>
        </div>
        <div class="settings-row">
          <div><h4>Volume Amplifier</h4><p>Boost output beyond 100% up to <strong>${Math.round((state.volumeBoost || 1) * 100)}%</strong> with soft limiting to reduce clipping</p></div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <input type="range" id="settingsBoostRange" min="100" max="300" step="5" value="${Math.round((state.volumeBoost || 1) * 100)}" style="width:120px;accent-color:var(--accent);cursor:pointer" aria-label="Volume amplifier percentage">
            <span id="settingsBoostVal" style="font-family:var(--font-mono);font-size:12px;min-width:40px;color:${(state.volumeBoost || 1) > 1 ? 'var(--accent)' : 'var(--text-primary)'}">${Math.round((state.volumeBoost || 1) * 100)}%</span>
            <button type="button" class="folder-mini-btn" data-set-boost="1">100%</button>
            <button type="button" class="folder-mini-btn" data-set-boost="2">200%</button>
            <button type="button" class="folder-mini-btn" data-set-boost="3">300%</button>
          </div>
        </div>
        <div class="settings-row">
          <div><h4>Audio Normalization</h4><p>Smooth out volume spikes using a real-time Web Audio compressor</p></div>
          <button class="toggle-switch ${state.normalize ? 'on' : ''}" id="toggleNormalizeBtn" aria-label="Toggle normalization"></button>
        </div>
        <div class="settings-row">
          <div><h4>Autoplay</h4><p>Keep the music going seamlessly when your playlist ends</p></div>
          <button class="toggle-switch ${state.autoplay ? 'on' : ''}" id="toggleAutoplayBtn" aria-label="Toggle autoplay"></button>
        </div>
        <div class="settings-row">
          <div><h4>5-Band Graphic Equalizer</h4><p>Current preset: <strong>${esc(state.eqPreset)}</strong></p></div>
          <button class="outline-pill-btn" id="settingsOpenEqBtn">Open Equalizer</button>
        </div>
        <div class="settings-row">
          <div><h4>Export Library Backup</h4><p>Download all your playlists, likes, and stats as a JSON file</p></div>
          <button class="outline-pill-btn" id="settingsExportBtn">Export JSON</button>
        </div>
        <div class="settings-row">
          <div><h4>Reset Local Data</h4><p>Restore default playlists, likes, and preferences</p></div>
          <button class="btn-danger" id="settingsResetBtn">Reset Everything</button>
        </div>
      </div>
      <div class="settings-group">
        <div class="settings-row">
          <div>
            <h4>Browser Extension</h4>
            <p>Status: <strong style="color:${document.documentElement.dataset.noappmusicExt ? 'var(--accent)' : 'var(--text-secondary)'}">${document.documentElement.dataset.noappmusicExt ? `Installed (v${esc(document.documentElement.dataset.noappmusicExt)})` : 'Not detected'}</strong> • Control playback &amp; amplifier from any tab</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a href="/noappmusic-extension.zip" download="noappmusic-extension.zip" class="btn-primary" style="text-decoration:none">Download .zip</a>
            <button type="button" class="outline-pill-btn" id="extInstallGuideBtn">How to install</button>
          </div>
        </div>
        <div class="settings-row">
          <div><h4>Show Extension Download Prompt</h4><p>Ask to download the extension when it isn&apos;t installed</p></div>
          <button class="toggle-switch ${state.extPromptEnabled !== false ? 'on' : ''}" id="toggleExtPromptBtn" aria-label="Toggle extension download prompt"></button>
        </div>
        <div class="settings-row">
          <div><h4>Floating Mini Tab</h4><p>Show a compact side tab on the main window when the extension is installed</p></div>
          <button class="toggle-switch ${state.miniTabEnabled !== false ? 'on' : ''}" id="toggleMiniTabBtn" aria-label="Toggle floating mini tab"></button>
        </div>
        <div class="settings-row">
          <div><h4>Always-on-Top Mini Window (PiP)</h4><p>Enable pinning the mini player above all other apps in Chrome/Edge</p></div>
          <button class="toggle-switch ${state.alwaysOnTopEnabled !== false ? 'on' : ''}" id="toggleAlwaysOnTopBtn" aria-label="Toggle always-on-top mini window"></button>
        </div>
        <div class="settings-row">
          <div><h4>Sync Playback to Extension</h4><p>Allow the browser extension popup to read and control playback</p></div>
          <button class="toggle-switch ${state.extSyncEnabled !== false ? 'on' : ''}" id="toggleExtSyncBtn" aria-label="Toggle extension playback sync"></button>
        </div>
      </div>
    `;
    const sBoostRange = $('settingsBoostRange');
    const sBoostVal = $('settingsBoostVal');
    if (sBoostRange) {
      sBoostRange.addEventListener('input', () => {
        const p = Number(sBoostRange.value);
        setBoost(p / 100);
        if (sBoostVal) {
          sBoostVal.textContent = p + '%';
          sBoostVal.style.color = p > 100 ? 'var(--accent)' : 'var(--text-primary)';
        }
      });
    }
  }

  // =========================================================================
  // Right Side Panel (Now Playing / Queue / Lyrics / Visualizer)
  // =========================================================================
  function openRightPanel(tab) {
    if (runtime.rightPanelOpen && runtime.rightTab === tab) {
      closeRightPanel();
      return;
    }
    runtime.rightPanelOpen = true;
    runtime.rightTab = tab;
    rightPanel.classList.remove('hidden');
    rightResizeHandle.classList.remove('hidden');
    renderRightPanel();
    updatePlayerUI();
  }

  function closeRightPanel() {
    runtime.rightPanelOpen = false;
    rightPanel.classList.add('hidden');
    rightResizeHandle.classList.add('hidden');
    updatePlayerUI();
  }

  const LYRICS_CACHE_KEY = 'noappmusic_lyrics_cache_v1';
  const onlineLyricsCache = new Map(); // trackId -> { found, synced, source, lines, trackName, artistName, loading, error }
  try {
    const rawLyrics = localStorage.getItem(LYRICS_CACHE_KEY);
    if (rawLyrics) {
      const parsedLyrics = JSON.parse(rawLyrics);
      Object.entries(parsedLyrics || {}).forEach(([k, v]) => {
        if (v && Array.isArray(v.lines)) onlineLyricsCache.set(k, v);
      });
    }
  } catch (e) {}
  function persistLyricsCache() {
    try {
      const entries = Array.from(onlineLyricsCache.entries()).filter(([, v]) => v && v.found && Array.isArray(v.lines) && v.lines.length);
      const trimmed = entries.slice(-50);
      const obj = {};
      trimmed.forEach(([k, v]) => { obj[k] = v; });
      localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(obj));
    } catch (e) {}
  }
  function isPlaceholderLyrics(track) {
    if (!track || !Array.isArray(track.lyrics) || !track.lyrics.length) return true;
    if (track.lyrics.length === 1) {
      const txt = String(track.lyrics[0].text || '');
      if (txt.startsWith('♪ Playing from') || txt.startsWith('♪ Streaming directly') || txt === 'Instrumental') return true;
    }
    return false;
  }
  function getEffectiveLyrics(track) {
    if (!track) return { lines: [], synced: false, source: 'none', loading: false, found: false };
    const cached = onlineLyricsCache.get(track.id);
    if (cached) {
      if (cached.loading) return { lines: [], synced: false, source: '', loading: true, found: false };
      if (cached.found && cached.lines && cached.lines.length) return cached;
      return { lines: [], synced: false, source: 'none', loading: false, found: false, error: cached.error || '' };
    }
    if (!isPlaceholderLyrics(track)) {
      return { lines: track.lyrics, synced: true, source: 'Built-in', loading: false, found: true };
    }
    return { lines: [], synced: false, source: '', loading: false, found: false };
  }
  async function fetchLyricsOnline(track, overrideTitle = '', overrideArtist = '', force = false) {
    if (!track) return;
    if (!runtime.isOnline) {
      onlineLyricsCache.set(track.id, { found: false, synced: false, source: 'offline', lines: [], loading: false, error: 'You are offline — connect to search lyrics online.' });
      if (runtime.rightPanelOpen && runtime.rightTab === 'lyrics' && runtime.currentTrackId === track.id) renderRightPanel();
      return;
    }
    const existing = onlineLyricsCache.get(track.id);
    if (!force && existing && (existing.loading || existing.found || existing.source === 'none')) return;

    const searchTitle = (overrideTitle || track.title || '').trim();
    const rawArtist = overrideArtist !== undefined && overrideArtist !== '' ? overrideArtist : (trackArtistName(track) || '');
    const searchArtist = ['Local Artist', 'Unknown', 'Unknown Artist'].includes(rawArtist.trim()) ? '' : rawArtist.trim();
    if (!searchTitle) return;

    onlineLyricsCache.set(track.id, { found: false, synced: false, source: '', lines: [], loading: true });
    if (runtime.rightPanelOpen && runtime.rightTab === 'lyrics' && runtime.currentTrackId === track.id) renderRightPanel();
    if (runtime.fullscreenOpen && runtime.fsMode === 'lyrics' && runtime.currentTrackId === track.id) updateFullscreenMeta();

    try {
      const qs = new URLSearchParams({
        title: searchTitle,
        artist: searchArtist,
        album: trackAlbumName(track) || '',
        duration: String(Math.round(audio.track && audio.track.id === track.id ? audio.getDuration() : (track.duration || 0)))
      });
      const res = await fetch(`/api/lyrics?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        onlineLyricsCache.set(track.id, { found: false, synced: false, source: 'error', lines: [], loading: false, error: data.error || 'Could not fetch lyrics right now.' });
      } else if (data.found && Array.isArray(data.lines) && data.lines.length) {
        const record = {
          found: true,
          synced: !!data.synced,
          source: data.source || 'Online',
          trackName: data.trackName || searchTitle,
          artistName: data.artistName || searchArtist,
          lines: data.lines,
          loading: false
        };
        onlineLyricsCache.set(track.id, record);
        track.lyrics = data.lines;
        persistLyricsCache();
        if (force) toast(record.synced ? `Found synced lyrics (${record.source})` : `Found lyrics (${record.source})`, 'success');
      } else {
        onlineLyricsCache.set(track.id, { found: false, synced: false, source: 'none', lines: [], loading: false, error: `No lyrics found for "${searchTitle}". Try editing title & artist above.` });
        if (force) toast(`No lyrics found for "${searchTitle}"`);
      }
    } catch (e) {
      onlineLyricsCache.set(track.id, { found: false, synced: false, source: 'error', lines: [], loading: false, error: 'Could not reach lyrics service.' });
    }

    if (runtime.rightPanelOpen && runtime.rightTab === 'lyrics' && runtime.currentTrackId === track.id) renderRightPanel();
    if (runtime.fullscreenOpen && runtime.fsMode === 'lyrics' && runtime.currentTrackId === track.id) updateFullscreenMeta();
  }

  function renderLyricsPanelMarkup(t) {
    const info = getEffectiveLyrics(t);
    const defaultArtist = ['Local Artist', 'Unknown', 'Unknown Artist'].includes(trackArtistName(t)) ? '' : trackArtistName(t);
    const badgeText = info.loading
      ? 'Searching…'
      : info.found
        ? (info.synced ? `Synced • ${info.source}` : `Plain • ${info.source}`)
        : 'No lyrics';

    const toolbar = `
      <div class="lyrics-toolbar">
        <span class="lyrics-badge ${info.synced ? 'synced' : ''}">${esc(badgeText)}</span>
        <button type="button" class="folder-mini-btn" id="lyricsToggleSearchBtn">${runtime.lyricsSearchOpen ? 'Hide Search' : 'Search Lyrics'}</button>
      </div>
      ${runtime.lyricsSearchOpen ? `
        <form class="lyrics-search-form" id="lyricsSearchForm">
          <input class="detail-filter-input" id="lyricsSearchTitle" placeholder="Song title" value="${esc(t.title || '')}">
          <input class="detail-filter-input" id="lyricsSearchArtist" placeholder="Artist (optional)" value="${esc(defaultArtist)}">
          <button type="submit" class="folder-mini-btn play">Find</button>
        </form>
      ` : ''}
    `;

    if (info.loading) {
      return `${toolbar}<div class="empty-state" style="padding:36px 12px"><h3>Searching lyrics…</h3><p>Looking up "${esc(t.title)}" online</p></div>`;
    }
    if (!info.lines || !info.lines.length) {
      return `
        ${toolbar}
        <div class="empty-state" style="padding:32px 12px">
          <h3>No lyrics yet</h3>
          <p>${esc(info.error || 'Search online to load lyrics for this song.')}</p>
          <button type="button" class="btn-primary" id="lyricsFetchNowBtn">Search Online Lyrics</button>
        </div>
      `;
    }
    return `
      ${toolbar}
      ${info.lines.map((line, i) =>
        `<div class="lyrics-line" data-lyric-idx="${i}" data-lyric-time="${line.time}">${esc(line.text)}</div>`
      ).join('')}
    `;
  }

  function wireLyricsPanelEvents(t) {
    const toggleBtn = $('lyricsToggleSearchBtn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        runtime.lyricsSearchOpen = !runtime.lyricsSearchOpen;
        renderRightPanel();
      });
    }
    const fetchBtn = $('lyricsFetchNowBtn');
    if (fetchBtn) {
      fetchBtn.addEventListener('click', () => {
        fetchLyricsOnline(t, t.title, trackArtistName(t), true);
      });
    }
    const form = $('lyricsSearchForm');
    if (form) {
      form.addEventListener('submit', e => {
        e.preventDefault();
        const qt = ($('lyricsSearchTitle')?.value || '').trim();
        const qa = ($('lyricsSearchArtist')?.value || '').trim();
        if (!qt) {
          toast('Enter a song title to search lyrics', 'danger');
          return;
        }
        fetchLyricsOnline(t, qt, qa, true);
      });
    }
  }

  function renderRightPanel() {
    document.querySelectorAll('.right-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.rtab === runtime.rightTab);
    });
    const t = getTrack(runtime.currentTrackId) || DATA.TRACKS[0];
    const ar = getArtist(t.artistId);
    const arName = trackArtistName(t);

    if (runtime.rightTab === 'now') {
      const nextId = runtime.userQueue[0] || runtime.contextTrackIds[runtime.contextTrackIds.indexOf(t.id) + 1];
      const nextT = nextId ? getTrack(nextId) : null;
      rightPanelBody.innerHTML = `
        <img src="${esc(t.cover)}" alt="" class="np-cover">
        <div class="np-title-row">
          <div>
            <div class="np-title">${esc(t.title)}</div>
            <div class="np-artist"><button data-artist-link="${esc(ar.id)}">${esc(arName)}</button></div>
          </div>
          <button class="icon-btn like-btn ${state.likedIds.includes(t.id) ? 'liked' : ''}" data-like-id="${esc(t.id)}">${ICONS.heart}</button>
        </div>
        <div class="np-card">
          <h4><span>${t.provider ? (t.provider === 'audius' ? 'Streaming via Audius' : '30s Preview via iTunes') : (t.localUrl ? 'Local file details' : 'About the artist')}</span></h4>
          <img src="${esc(t.provider || t.localUrl ? t.cover : ar.cover)}" alt="" class="np-artist-img">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <strong>${esc(arName)}</strong>
            ${(t.provider || t.localUrl) ? '' : `<button class="outline-pill-btn ${state.followedArtistIds.includes(ar.id) ? 'active' : ''}" style="padding:4px 12px;font-size:12px" data-follow-artist="${esc(ar.id)}">${state.followedArtistIds.includes(ar.id) ? 'Following' : 'Follow'}</button>`}
          </div>
          ${t.provider
            ? `<p>${esc(t.albumName || t.genre || 'Real Music Stream')}${t.plays ? ` • ${formatCount(t.plays)} plays` : ''}</p><p style="margin-top:6px">${t.provider === 'audius' ? 'Full-length real song streamed free from Audius.' : '30-second high-quality preview from iTunes.'}</p>`
            : (t.localUrl
              ? `<p>Folder: <strong>${esc(t.folderName || 'Local Files')}</strong></p>${t.relativePath ? `<p style="margin-top:4px;word-break:break-word;opacity:0.8">${esc(t.relativePath)}</p>` : ''}`
              : `<p>${formatNumber(ar.monthlyListeners)} monthly listeners</p><p style="margin-top:6px">${esc(ar.bio)}</p>`)
          }
        </div>
        ${nextT ? `
          <div class="np-card">
            <h4><span>Next in queue</span><button style="color:var(--accent);font-size:12px" data-rtab-jump="queue">Open queue</button></h4>
            <div class="queue-item" data-track-id="${esc(nextT.id)}">
              <img src="${esc(nextT.cover)}" alt="">
              <div class="queue-item-meta">
                <div class="queue-item-title">${esc(nextT.title)}</div>
                <div class="queue-item-sub">${esc(trackArtistName(nextT))}</div>
              </div>
            </div>
          </div>
        ` : ''}
      `;
    } else if (runtime.rightTab === 'queue') {
      const idx = runtime.contextTrackIds.indexOf(t.id);
      const upcoming = runtime.contextTrackIds.slice(idx + 1).map(getTrack).filter(Boolean);
      const upNext = runtime.userQueue.map(getTrack).filter(Boolean);
      rightPanelBody.innerHTML = `
        <div class="queue-section-title"><span>Now playing</span></div>
        <div class="queue-item current">
          <img src="${esc(t.cover)}" alt="">
          <div class="queue-item-meta">
            <div class="queue-item-title">${esc(t.title)}</div>
            <div class="queue-item-sub">${esc(arName)}</div>
          </div>
        </div>
        ${upNext.length ? `
          <div class="queue-section-title">
            <span>Next in queue</span>
            <button id="clearQueueBtn" style="color:var(--text-secondary);font-size:11.5px">Clear</button>
          </div>
          ${upNext.map((qt, i) => `
            <div class="queue-item" data-queue-play-idx="${i}">
              <img src="${esc(qt.cover)}" alt="">
              <div class="queue-item-meta">
                <div class="queue-item-title">${esc(qt.title)}</div>
                <div class="queue-item-sub">${esc(trackArtistName(qt))}</div>
              </div>
              <button class="icon-btn btn-xs" data-remove-queue="${i}" title="Remove">${ICONS.close}</button>
            </div>
          `).join('')}
        ` : ''}
        <div class="queue-section-title"><span>Next from: ${esc(runtime.contextName)}</span></div>
        ${upcoming.slice(0, 15).map(ut => `
          <div class="queue-item" data-track-id="${esc(ut.id)}">
            <img src="${esc(ut.cover)}" alt="">
            <div class="queue-item-meta">
              <div class="queue-item-title">${esc(ut.title)}</div>
              <div class="queue-item-sub">${esc(trackArtistName(ut))}</div>
            </div>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);font-size:12.5px">End of queue</p>'}
      `;
    } else if (runtime.rightTab === 'lyrics') {
      rightPanelBody.innerHTML = renderLyricsPanelMarkup(t);
      wireLyricsPanelEvents(t);
      const info = getEffectiveLyrics(t);
      if (!info.found && !info.loading && !onlineLyricsCache.has(t.id) && runtime.isOnline) {
        fetchLyricsOnline(t);
      }
      runtime.activeLyricIdx = -1;
      syncLyricsHighlight(audio.getCurrentTime());
    } else if (runtime.rightTab === 'viz') {
      rightPanelBody.innerHTML = `
        <canvas id="panelVizCanvas" class="viz-panel-canvas" width="320" height="220"></canvas>
        <div class="viz-style-pills">
          ${['bars', 'wave', 'circle', 'particles'].map(m =>
            `<button class="filter-pill ${state.vizStyle === m ? 'active' : ''}" data-viz-style="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`
          ).join('')}
        </div>
        <div class="np-card">
          <h4><span>Audio Engine</span><span style="color:var(--accent);font-size:11.5px">${audio.sourceKind === 'online' ? (t.provider === 'audius' ? 'AUDIUS LIVE' : 'ITUNES 30S') : (audio.sourceKind === 'local' ? 'LOCAL FILE' : 'SYNTH FALLBACK')}</span></h4>
          <p><strong>${esc(t.title)}</strong> — ${t.synth ? `${t.synth.bpm} BPM • ${t.synth.preset.toUpperCase()} preset` : 'Hi-Fi Local Stream'}</p>
          <p style="margin-top:6px">EQ Preset: <strong>${esc(state.eqPreset)}</strong></p>
          <button class="outline-pill-btn" style="margin-top:10px;width:100%" id="panelOpenEqBtn">Customize 5-Band EQ</button>
        </div>
      `;
    }
  }

  function syncLyricsHighlight(curSec) {
    const t = getTrack(runtime.currentTrackId);
    const info = getEffectiveLyrics(t);
    const lines = info.lines || [];
    if (!t || !lines.length) return;
    let active = 0;
    for (let i = 0; i < lines.length; i++) {
      if (curSec >= lines[i].time) active = i;
    }
    if (active === runtime.activeLyricIdx) return;
    runtime.activeLyricIdx = active;

    const containers = [];
    if (runtime.rightPanelOpen && runtime.rightTab === 'lyrics') containers.push(rightPanelBody);
    if (runtime.fullscreenOpen && runtime.fsMode === 'lyrics') containers.push($('fsLyricsView'));

    containers.forEach(box => {
      box.querySelectorAll('.lyrics-line').forEach((el, i) => {
        el.classList.toggle('active', i === active);
        el.classList.toggle('past', i < active);
        if (i === active) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });
  }

  // =========================================================================
  // Real-time Canvas Audio Visualizer (4 Modes!)
  // =========================================================================
  const particles = Array.from({ length: 42 }, (_, i) => ({
    angle: (i / 42) * Math.PI * 2,
    radius: 0.25 + (i % 5) * 0.14,
    speed: 0.004 + (i % 4) * 0.0025
  }));

  function drawVisualizer(canvas, full = false) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const freq = audio.getFrequencyData();
    const wave = audio.getTimeDomainData();
    const accent = state.accentColor || '#ff5c35';
    const mode = state.vizStyle || 'bars';

    if (mode === 'bars') {
      const count = full ? 64 : 36;
      const gap = 3 * dpr;
      const barW = Math.max(2, (w - gap * (count - 1)) / count);
      for (let i = 0; i < count; i++) {
        const val = freq[Math.floor((i / count) * (freq.length * 0.8))] / 255;
        const barH = Math.max(4 * dpr, val * h * (full ? 0.65 : 0.85));
        const x = i * (barW + gap);
        const y = full ? h - barH : (h - barH) / 2;
        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.5, accent);
        grad.addColorStop(1, accent + '55');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x, y, barW, barH, 3 * dpr) : ctx.rect(x, y, barW, barH);
        ctx.fill();
      }
    } else if (mode === 'wave') {
      ctx.lineWidth = 2.5 * dpr;
      ctx.strokeStyle = accent;
      ctx.beginPath();
      const slice = w / wave.length;
      for (let i = 0; i < wave.length; i++) {
        const v = (wave[i] - 128) / 128;
        const y = h / 2 + v * h * 0.38;
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      for (let i = 0; i < wave.length; i++) {
        const v = (wave[i] - 128) / 128;
        const y = h / 2 - v * h * 0.25;
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.stroke();
    } else if (mode === 'circle') {
      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.24;
      const bars = 60;
      for (let i = 0; i < bars; i++) {
        const v = freq[i % freq.length] / 255;
        const ang = (i / bars) * Math.PI * 2;
        const len = baseR * 0.15 + v * baseR * 1.1;
        ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : accent;
        ctx.lineWidth = 3 * dpr;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * baseR, cy + Math.sin(ang) * baseR);
        ctx.lineTo(cx + Math.cos(ang) * (baseR + len), cy + Math.sin(ang) * (baseR + len));
        ctx.stroke();
      }
    } else if (mode === 'particles') {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w, h) * 0.44;
      const bass = freq[2] / 255;
      particles.forEach((p, idx) => {
        p.angle += p.speed * (1 + bass * 2.5);
        const f = freq[(idx * 2) % freq.length] / 255;
        const dist = p.radius * maxR * (0.85 + bass * 0.45);
        const x = cx + Math.cos(p.angle) * dist;
        const y = cy + Math.sin(p.angle) * dist;
        ctx.fillStyle = idx % 2 === 0 ? accent : '#ffffff';
        ctx.globalAlpha = 0.35 + f * 0.65;
        ctx.beginPath();
        ctx.arc(x, y, (3 + f * 8) * dpr, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
  }

  function startVisualizerLoop() {
    if (runtime.vizRafId) return;
    const loop = () => {
      if (runtime.rightPanelOpen && runtime.rightTab === 'viz') {
        drawVisualizer($('panelVizCanvas'), false);
      }
      if (runtime.fullscreenOpen) {
        drawVisualizer($('fsCanvas'), true);
      }
      runtime.vizRafId = requestAnimationFrame(loop);
    };
    runtime.vizRafId = requestAnimationFrame(loop);
  }
  startVisualizerLoop();

  // =========================================================================
  // Fullscreen Now Playing Overlay
  // =========================================================================
  function openFullscreen() {
    runtime.fullscreenOpen = true;
    fsOverlay.classList.remove('hidden');
    fsOverlay.setAttribute('aria-hidden', 'false');
    updateFullscreenMeta();
    setFullscreenMode(runtime.fsMode);
  }

  function closeFullscreen() {
    runtime.fullscreenOpen = false;
    fsOverlay.classList.add('hidden');
    fsOverlay.setAttribute('aria-hidden', 'true');
  }

  function updateFullscreenMeta() {
    const t = getTrack(runtime.currentTrackId) || DATA.TRACKS[0];
    $('fsContextLabel').textContent = runtime.contextName;
    $('fsCover').src = t.cover;
    $('fsTitle').textContent = t.title;
    $('fsArtist').textContent = trackArtistName(t);
    $('fsBackdrop').style.background = `radial-gradient(circle at 30% 30%, ${t.color || state.accentColor}66, #0c0c0c 72%)`;
    const lv = $('fsLyricsView');
    const info = getEffectiveLyrics(t);
    if (info.loading) {
      lv.innerHTML = '<div class="lyrics-line active">Searching lyrics online…</div>';
    } else if (info.lines && info.lines.length) {
      lv.innerHTML = info.lines.map((line, i) =>
        `<div class="lyrics-line" data-lyric-idx="${i}" data-lyric-time="${line.time}">${esc(line.text)}</div>`
      ).join('');
    } else {
      lv.innerHTML = `<div class="lyrics-line active">${esc(info.error || 'No lyrics found yet — open the Lyrics panel to search.')}</div>`;
    }
    runtime.activeLyricIdx = -1;
    syncLyricsHighlight(audio.getCurrentTime());
    updatePlayerUI();
  }

  function setFullscreenMode(mode) {
    runtime.fsMode = mode;
    document.querySelectorAll('[data-fs-mode]').forEach(b => b.classList.toggle('active', b.dataset.fsMode === mode));
    $('fsArtView').classList.toggle('hidden', mode !== 'art');
    $('fsLyricsView').classList.toggle('hidden', mode !== 'lyrics');
    $('fsVizControls').classList.toggle('hidden', mode !== 'viz');
    if (mode === 'lyrics') {
      const t = getTrack(runtime.currentTrackId);
      const info = getEffectiveLyrics(t);
      if (t && !info.found && !info.loading && !onlineLyricsCache.has(t.id) && runtime.isOnline) {
        fetchLyricsOnline(t);
      }
      runtime.activeLyricIdx = -1;
      syncLyricsHighlight(audio.getCurrentTime());
    }
  }

  // =========================================================================
  // Modals (Create/Edit Playlist, EQ, Shortcuts, Add-to-Playlist)
  // =========================================================================
  function openModal(html, opts = {}) {
    modalDialog.classList.toggle('modal-wide', !!opts.wide);
    modalDialog.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
    modalBackdrop.setAttribute('aria-hidden', 'false');
  }
  function closeModal() {
    runtime.pendingPlaylistFileCallback = null;
    modalDialog.classList.remove('modal-wide');
    modalBackdrop.classList.add('hidden');
    modalBackdrop.setAttribute('aria-hidden', 'true');
  }

  function openPlaylistModal(existingId = null, initialTrackIds = []) {
    const existing = existingId ? getPlaylist(existingId) : null;
    let selectedSwatchIdx = 0;
    const selectedIds = new Set(existing ? existing.trackIds : (Array.isArray(initialTrackIds) ? initialTrackIds.filter(Boolean) : []));
    let pickerFilter = 'all';
    let pickerQuery = '';

    openModal(`
      <div class="modal-header">
        <h2>${existing ? 'Edit playlist' : 'Create playlist'}</h2>
        <button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button>
      </div>
      <div class="form-field">
        <label>Name</label>
        <input class="form-input" id="plNameInput" value="${esc(existing ? existing.name : `My Playlist #${state.playlists.length + 1}`)}" maxlength="60">
      </div>
      <div class="form-field">
        <label>Description</label>
        <textarea class="form-textarea" id="plDescInput" placeholder="Add an optional description...">${esc(existing ? existing.description : '')}</textarea>
      </div>
      <div class="form-field">
        <label>Cover Theme</label>
        <div class="swatch-grid">
          ${DATA.PLAYLIST_COLOR_SWATCHES.map((sw, i) => `
            <button type="button" class="swatch-btn ${i === 0 ? 'active' : ''}" data-swatch-idx="${i}" style="background:linear-gradient(135deg,${sw.c1},${sw.c2})"></button>
          `).join('')}
        </div>
      </div>
      <div class="pl-picker-section">
        <div class="pl-picker-head">
          <label>Select songs from local files or opened folders</label>
          <span class="pl-picker-count" id="plPickerCount">${selectedIds.size} selected</span>
        </div>
        <div class="pl-picker-toolbar">
          <input class="form-input" id="plPickerSearch" placeholder="Search songs, artists, or folders…">
          <button type="button" class="outline-pill-btn" id="plPickerAddFilesBtn">+ Add Audio Files</button>
          <button type="button" class="folder-mini-btn" id="plPickerSelectAllBtn">Select all</button>
          <button type="button" class="folder-mini-btn" id="plPickerClearBtn">Clear</button>
        </div>
        <div class="pl-picker-filters" id="plPickerFilters">
          <button type="button" class="filter-pill active" data-pf="all">All</button>
          <button type="button" class="filter-pill" data-pf="folder">Opened Folders</button>
          <button type="button" class="filter-pill" data-pf="local">Added Files</button>
          <button type="button" class="filter-pill" data-pf="builtin">Built-in</button>
        </div>
        <div class="pl-picker-list" id="plPickerList"></div>
      </div>
      <div class="modal-actions">
        <button class="btn-secondary" id="modalCancelBtn">Cancel</button>
        <button class="btn-primary" id="plSaveBtn">${existing ? 'Save changes' : 'Create & Save'}</button>
      </div>
    `, { wide: true });

    const getVisibleCandidates = () => {
      const q = pickerQuery.trim().toLowerCase();
      return allTracks().filter(t => {
        const kind = trackSourceKind(t);
        if (pickerFilter === 'folder' && kind !== 'folder') return false;
        if (pickerFilter === 'local' && kind !== 'local') return false;
        if (pickerFilter === 'builtin' && kind !== 'builtin') return false;
        if (!q) return true;
        return t.title.toLowerCase().includes(q)
          || trackArtistName(t).toLowerCase().includes(q)
          || trackAlbumName(t).toLowerCase().includes(q)
          || (t.folderName || '').toLowerCase().includes(q);
      });
    };

    const renderPickerList = () => {
      const list = getVisibleCandidates();
      const el = $('plPickerList');
      const cntEl = $('plPickerCount');
      if (cntEl) cntEl.textContent = `${selectedIds.size} selected`;
      if (!el) return;
      el.innerHTML = list.slice(0, 120).map(t => {
        const checked = selectedIds.has(t.id);
        const kind = trackSourceKind(t);
        return `
          <button type="button" class="pl-picker-row ${checked ? 'checked' : ''}" data-pick-track="${esc(t.id)}">
            <span class="pl-picker-check">${checked ? '✓' : ''}</span>
            <img src="${esc(t.cover)}" alt="" class="pl-picker-thumb">
            <div class="pl-picker-meta">
              <div class="pl-picker-title">${esc(t.title)}<span class="source-badge ${kind === 'builtin' ? 'builtin' : ''}">${esc(trackSourceLabel(t))}</span></div>
              <div class="pl-picker-sub">${esc(trackArtistName(t))} • ${esc(trackAlbumName(t))}</div>
            </div>
          </button>
        `;
      }).join('') || '<div class="empty-state" style="padding:18px 8px"><p style="margin:0">No matching songs — try <strong>+ Add Audio Files</strong> or open a folder.</p></div>';

      el.querySelectorAll('[data-pick-track]').forEach(row => {
        row.addEventListener('click', () => {
          const tid = row.dataset.pickTrack;
          if (selectedIds.has(tid)) selectedIds.delete(tid);
          else selectedIds.add(tid);
          row.classList.toggle('checked', selectedIds.has(tid));
          row.querySelector('.pl-picker-check').textContent = selectedIds.has(tid) ? '✓' : '';
          if (cntEl) cntEl.textContent = `${selectedIds.size} selected`;
        });
      });
    };

    renderPickerList();

    $('plPickerSearch').addEventListener('input', e => {
      pickerQuery = e.target.value;
      renderPickerList();
    });
    modalDialog.querySelectorAll('#plPickerFilters [data-pf]').forEach(btn => {
      btn.addEventListener('click', () => {
        pickerFilter = btn.dataset.pf;
        modalDialog.querySelectorAll('#plPickerFilters [data-pf]').forEach(b => b.classList.toggle('active', b === btn));
        renderPickerList();
      });
    });
    $('plPickerSelectAllBtn').addEventListener('click', () => {
      getVisibleCandidates().forEach(t => selectedIds.add(t.id));
      renderPickerList();
    });
    $('plPickerClearBtn').addEventListener('click', () => {
      selectedIds.clear();
      renderPickerList();
    });
    $('plPickerAddFilesBtn').addEventListener('click', () => {
      runtime.pendingPlaylistFileCallback = addedIds => {
        addedIds.forEach(id => selectedIds.add(id));
        renderPickerList();
      };
      $('playlistAudioFileInput').click();
    });

    modalDialog.querySelectorAll('.swatch-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        modalDialog.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedSwatchIdx = Number(btn.dataset.swatchIdx);
      });
    });

    $('plSaveBtn').addEventListener('click', () => {
      const name = $('plNameInput').value.trim();
      const desc = $('plDescInput').value.trim();
      if (!name) {
        toast('Please enter a playlist name', 'danger');
        return;
      }
      const orderedIds = Array.from(selectedIds);
      orderedIds.forEach(id => {
        const tr = getTrack(id);
        if (tr) rememberSavedTrack(tr);
      });
      const sw = DATA.PLAYLIST_COLOR_SWATCHES[selectedSwatchIdx];
      const cover = DATA.makeCover({ ...sw, title: name.slice(0, 14), subtitle: desc ? desc.slice(0, 16) : `${orderedIds.length} songs`, seed: Math.floor(Math.random() * 900) + 100 });
      if (existing) {
        existing.name = name;
        existing.description = desc;
        existing.color = sw.c3;
        existing.cover = cover;
        existing.trackIds = orderedIds;
        saveState();
        toast(`Saved "${name}" (${orderedIds.length} songs)`, 'success');
        navigate({ view: 'playlist', id: existing.id }, false);
      } else {
        const pl = {
          id: uid('pl'),
          name,
          description: desc,
          creator: 'You',
          pinned: false,
          color: sw.c3,
          cover,
          trackIds: orderedIds
        };
        state.playlists.unshift(pl);
        saveState();
        toast(`Created "${name}" with ${orderedIds.length} song${orderedIds.length === 1 ? '' : 's'}`, 'success');
        navigate({ view: 'playlist', id: pl.id });
      }
      renderLibrary();
      closeModal();
    });
    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalCancelBtn').addEventListener('click', closeModal);
  }

  function openEqModal() {
    openModal(`
      <div class="modal-header">
        <h2>5-Band Equalizer</h2>
        <button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button>
      </div>
      <div class="eq-presets">
        ${Object.keys(AUDIO_MOD.EQ_PRESETS).map(name =>
          `<button class="filter-pill ${state.eqPreset === name ? 'active' : ''}" data-eq-preset="${esc(name)}">${esc(name)}</button>`
        ).join('')}
      </div>
      <div class="eq-sliders">
        ${AUDIO_MOD.EQ_BANDS.map((band, i) => `
          <div class="eq-band">
            <span class="eq-band-val" id="eqVal${i}">${state.eqGains[i] > 0 ? '+' : ''}${state.eqGains[i]}dB</span>
            <input type="range" class="eq-band-input" min="-12" max="12" step="1" value="${state.eqGains[i]}" data-eq-band="${i}">
            <span class="eq-band-label">${esc(band.label)}</span>
          </div>
        `).join('')}
      </div>
      <div class="modal-actions">
        <button class="btn-secondary" id="eqResetBtn">Reset Flat</button>
        <button class="btn-primary" id="modalCancelBtn">Done</button>
      </div>
    `);

    const syncUI = () => {
      AUDIO_MOD.EQ_BANDS.forEach((_, i) => {
        const g = state.eqGains[i];
        $('eqVal' + i).textContent = `${g > 0 ? '+' : ''}${g}dB`;
        const inp = modalDialog.querySelector(`[data-eq-band="${i}"]`);
        if (inp) inp.value = g;
      });
      modalDialog.querySelectorAll('[data-eq-preset]').forEach(b => {
        b.classList.toggle('active', b.dataset.eqPreset === state.eqPreset);
      });
      audio.setEQ(state.eqGains);
      saveState();
      updatePlayerUI();
    };

    modalDialog.querySelectorAll('[data-eq-preset]').forEach(b => {
      b.addEventListener('click', () => {
        const name = b.dataset.eqPreset;
        state.eqPreset = name;
        state.eqGains = AUDIO_MOD.EQ_PRESETS[name].slice();
        syncUI();
      });
    });

    modalDialog.querySelectorAll('[data-eq-band]').forEach(inp => {
      inp.addEventListener('input', () => {
        const i = Number(inp.dataset.eqBand);
        state.eqGains[i] = Number(inp.value);
        state.eqPreset = 'Custom';
        syncUI();
      });
    });

    $('eqResetBtn').addEventListener('click', () => {
      state.eqPreset = 'Flat';
      state.eqGains = [0, 0, 0, 0, 0];
      syncUI();
    });
    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalCancelBtn').addEventListener('click', closeModal);
  }

  const SHORTCUT_DEFS = [
    { id: 'playPause', label: 'Play / Pause', defaultCombo: 'Space' },
    { id: 'seekBack', label: 'Seek -5s', defaultCombo: 'ArrowLeft' },
    { id: 'seekForward', label: 'Seek +5s', defaultCombo: 'ArrowRight' },
    { id: 'volUp', label: 'Volume +5%', defaultCombo: 'ArrowUp' },
    { id: 'volDown', label: 'Volume -5%', defaultCombo: 'ArrowDown' },
    { id: 'prevTrack', label: 'Previous Track', defaultCombo: 'Shift+ArrowLeft' },
    { id: 'nextTrack', label: 'Next Track', defaultCombo: 'Shift+ArrowRight' },
    { id: 'mute', label: 'Mute / Unmute', defaultCombo: 'M' },
    { id: 'shuffle', label: 'Toggle Shuffle', defaultCombo: 'S' },
    { id: 'repeat', label: 'Cycle Repeat', defaultCombo: 'R' },
    { id: 'like', label: 'Like Current Song', defaultCombo: 'L' },
    { id: 'queue', label: 'Toggle Queue Panel', defaultCombo: 'Q' },
    { id: 'lyrics', label: 'Toggle Lyrics Panel', defaultCombo: 'Y' },
    { id: 'viz', label: 'Toggle Visualizer', defaultCombo: 'V' },
    { id: 'eq', label: 'Open Equalizer', defaultCombo: 'E' },
    { id: 'fullscreen', label: 'Fullscreen Player', defaultCombo: 'F' },
    { id: 'search', label: 'Focus Search', defaultCombo: 'Ctrl+K' },
    { id: 'searchAlt', label: 'Focus Search (Alt)', defaultCombo: '/' },
    { id: 'shortcuts', label: 'Keyboard Shortcuts', defaultCombo: '?' }
  ];

  function getShortcutCombo(id) {
    const def = SHORTCUT_DEFS.find(d => d.id === id);
    if (!def) return '';
    if (state.customShortcuts && Object.prototype.hasOwnProperty.call(state.customShortcuts, id)) {
      return state.customShortcuts[id] || '';
    }
    return def.defaultCombo;
  }

  function eventToCombo(e) {
    const key = e.key;
    if (!key || ['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return '';
    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    let mainKey = key;
    if (e.code === 'Space' || key === ' ') {
      mainKey = 'Space';
    } else if (key.length === 1 && /^[a-zA-Z]$/.test(key)) {
      mainKey = key.toUpperCase();
    }
    const isShiftedPunct = key.length === 1 && !/^[a-zA-Z0-9]$/.test(key) && key !== ' ';
    if (e.shiftKey && !isShiftedPunct) parts.push('Shift');
    parts.push(mainKey);
    return parts.join('+');
  }

  function formatShortcutCombo(combo) {
    if (!combo) return 'Unset';
    return combo
      .split('+')
      .map(part => {
        if (part === 'ArrowLeft') return '←';
        if (part === 'ArrowRight') return '→';
        if (part === 'ArrowUp') return '↑';
        if (part === 'ArrowDown') return '↓';
        if (part === 'Ctrl') return 'Ctrl/Cmd';
        return part;
      })
      .join(' + ');
  }

  function openShortcutsModal() {
    let recordingId = null;
    let captureHandler = null;

    const cleanupCapture = () => {
      if (captureHandler) {
        document.removeEventListener('keydown', captureHandler, true);
        captureHandler = null;
      }
      recordingId = null;
    };

    const renderModal = (statusMsg = '') => {
      const hasCustom = state.customShortcuts && Object.keys(state.customShortcuts).length > 0;
      openModal(`
        <div class="modal-header">
          <h2>Keyboard Shortcuts</h2>
          <button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button>
        </div>
        <p class="shortcut-hint">${statusMsg ? esc(statusMsg) : 'Click any shortcut badge to change it. Press Esc to cancel, or Backspace/Delete to clear.'}</p>
        <div class="shortcut-grid">
          ${SHORTCUT_DEFS.map(def => {
            const combo = getShortcutCombo(def.id);
            const isRec = recordingId === def.id;
            const labelText = isRec ? 'Press key...' : formatShortcutCombo(combo);
            const cls = `kbd shortcut-edit-btn${isRec ? ' recording' : ''}${!combo && !isRec ? ' unset' : ''}`;
            return `<div class="shortcut-row"><span>${esc(def.label)}</span><button type="button" class="${cls}" data-shortcut-id="${esc(def.id)}" title="Click to change shortcut">${esc(labelText)}</button></div>`;
          }).join('')}
          <div class="shortcut-row"><span>Close Modal / Overlay</span><span class="kbd">Esc</span></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" id="shortcutResetBtn"${hasCustom ? '' : ' disabled'}>Reset Defaults</button>
          <button type="button" class="btn-primary" id="modalCancelBtn">Done</button>
        </div>
      `);

      const closeWithCleanup = () => {
        cleanupCapture();
        closeModal();
      };
      $('modalCloseBtn').addEventListener('click', closeWithCleanup);
      $('modalCancelBtn').addEventListener('click', closeWithCleanup);

      const resetBtn = $('shortcutResetBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          cleanupCapture();
          state.customShortcuts = {};
          saveState();
          renderModal('All shortcuts reset to defaults.');
        });
      }

      document.querySelectorAll('[data-shortcut-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.shortcutId;
          cleanupCapture();
          recordingId = id;
          renderModal('Listening for a key combo... Press Esc to cancel or Backspace to unset.');

          captureHandler = e => {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') {
              cleanupCapture();
              renderModal('Shortcut edit cancelled.');
              return;
            }
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;

            if (!state.customShortcuts || typeof state.customShortcuts !== 'object') {
              state.customShortcuts = {};
            }

            if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.metaKey && !e.altKey) {
              state.customShortcuts[id] = '';
              saveState();
              const def = SHORTCUT_DEFS.find(d => d.id === id);
              cleanupCapture();
              renderModal(`Cleared shortcut for ${def ? def.label : id}.`);
              return;
            }

            const combo = eventToCombo(e);
            if (!combo) return;

            let clearedLabel = '';
            SHORTCUT_DEFS.forEach(other => {
              if (other.id !== id && getShortcutCombo(other.id) === combo) {
                state.customShortcuts[other.id] = '';
                clearedLabel = other.label;
              }
            });

            const def = SHORTCUT_DEFS.find(d => d.id === id);
            if (def && combo === def.defaultCombo) {
              delete state.customShortcuts[id];
            } else {
              state.customShortcuts[id] = combo;
            }
            saveState();
            cleanupCapture();
            const msg = clearedLabel
              ? `Set ${def ? def.label : id} to ${formatShortcutCombo(combo)} (removed from ${clearedLabel}).`
              : `Set ${def ? def.label : id} to ${formatShortcutCombo(combo)}.`;
            renderModal(msg);
          };

          document.addEventListener('keydown', captureHandler, true);
        });
      });
    };

    renderModal();
  }

  function openAddToPlaylistModal(trackOrIds) {
    const ids = (Array.isArray(trackOrIds) ? trackOrIds : [trackOrIds]).filter(id => !!getTrack(id));
    if (!ids.length) return;
    const isMulti = ids.length > 1;
    const singleTrack = isMulti ? null : getTrack(ids[0]);
    const headerTitle = isMulti ? `Save ${ids.length} songs to playlist` : `Save "${singleTrack.title}" to playlist`;

    openModal(`
      <div class="modal-header">
        <h2>${esc(headerTitle)}</h2>
        <button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">
        <button type="button" class="pl-modal-quick-row" id="modalNewPlQuick">
          <span style="font-size:18px;color:var(--accent);line-height:1">＋</span>
          <span>New playlist${isMulti ? ` with these ${ids.length} songs` : ''}</span>
        </button>
        ${state.playlists.map(pl => {
          const allIn = ids.every(id => pl.trackIds.includes(id));
          const someIn = ids.some(id => pl.trackIds.includes(id));
          return `
            <button class="library-item" data-pick-pl="${esc(pl.id)}">
              <img src="${esc(pl.cover)}" alt="" class="library-item-cover">
              <div class="library-item-meta">
                <div class="library-item-title">${esc(pl.name)}</div>
                <div class="library-item-sub">${allIn ? 'Saved in playlist' : (someIn ? 'Some songs already added' : `${pl.trackIds.length} songs`)}</div>
              </div>
              <span style="color:var(--accent);font-weight:800;font-size:16px">${allIn ? '✓' : '+'}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="modal-actions">
        <button class="btn-primary" id="modalCancelBtn">Done</button>
      </div>
    `);
    modalDialog.querySelectorAll('[data-pick-pl]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pl = getPlaylist(btn.dataset.pickPl);
        if (!pl) return;
        const allIn = ids.every(id => pl.trackIds.includes(id));
        if (!isMulti && allIn) {
          pl.trackIds = pl.trackIds.filter(id => id !== ids[0]);
          saveState();
          toast(`Removed from "${pl.name}"`);
        } else {
          let addedCount = 0;
          ids.forEach(id => {
            if (!pl.trackIds.includes(id)) {
              const tr = getTrack(id);
              if (tr) rememberSavedTrack(tr);
              pl.trackIds.push(id);
              addedCount++;
            }
          });
          saveState();
          toast(addedCount ? `Added ${addedCount} song${addedCount === 1 ? '' : 's'} to "${pl.name}"` : `Already in "${pl.name}"`, addedCount ? 'success' : '');
        }
        renderLibrary();
        if (currentRoute().view === 'playlist' && currentRoute().id === pl.id) renderMainView();
        openAddToPlaylistModal(ids);
      });
    });
    $('modalNewPlQuick').addEventListener('click', () => openPlaylistModal(null, ids));
    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalCancelBtn').addEventListener('click', closeModal);
  }

  // =========================================================================
  // Sleep Timer
  // =========================================================================
  function setSleepTimer(minutesOrMode) {
    clearSleepTimer();
    if (!minutesOrMode) {
      toast('Sleep timer cancelled');
      return;
    }
    if (minutesOrMode === 'end-of-track') {
      runtime.sleepTimerEnd = 'end-of-track';
      $('sleepBadge').textContent = 'Track';
      $('sleepBadge').classList.remove('hidden');
      $('sleepTimerBtn').classList.add('active');
      toast('Sleep timer set: end of current track');
      return;
    }
    runtime.sleepTimerEnd = Date.now() + minutesOrMode * 60000;
    $('sleepTimerBtn').classList.add('active');
    $('sleepBadge').classList.remove('hidden');
    const tick = () => {
      const rem = Math.max(0, Math.ceil((runtime.sleepTimerEnd - Date.now()) / 1000));
      if (rem <= 0) {
        clearSleepTimer();
        audio.pause();
        updatePlayerUI();
        toast('Sleep timer paused playback');
        return;
      }
      const m = Math.floor(rem / 60);
      const s = rem % 60;
      $('sleepBadge').textContent = `${m}:${s < 10 ? '0' + s : s}`;
    };
    tick();
    runtime.sleepIntervalId = setInterval(tick, 1000);
    toast(`Sleep timer set for ${minutesOrMode} min`);
  }

  function clearSleepTimer() {
    if (runtime.sleepIntervalId) {
      clearInterval(runtime.sleepIntervalId);
      runtime.sleepIntervalId = null;
    }
    runtime.sleepTimerEnd = null;
    $('sleepBadge').classList.add('hidden');
    $('sleepTimerBtn').classList.remove('active');
  }

  // =========================================================================
  // Popovers & Context Menu
  // =========================================================================
  function hideOverlays() {
    popoverEl.classList.add('hidden');
    contextMenuEl.classList.add('hidden');
  }

  function showPopoverAt(anchorEl, html) {
    popoverEl.innerHTML = html;
    popoverEl.classList.remove('hidden');
    const rect = anchorEl.getBoundingClientRect();
    const pRect = popoverEl.getBoundingClientRect();
    let left = rect.right - pRect.width;
    let top = rect.bottom + 8;
    if (top + pRect.height > window.innerHeight - 12) {
      top = Math.max(12, rect.top - pRect.height - 8);
    }
    left = Math.max(12, Math.min(window.innerWidth - pRect.width - 12, left));
    popoverEl.style.left = left + 'px';
    popoverEl.style.top = top + 'px';
  }

  function showTrackContextMenu(x, y, trackId, playlistId = null) {
    const t = getTrack(trackId);
    if (!t) return;
    const ar = getArtist(t.artistId);
    const arName = trackArtistName(t);
    const al = getAlbum(t.albumId);
    const alName = trackAlbumName(t);
    const liked = state.likedIds.includes(trackId);

    contextMenuEl.innerHTML = `
      <button class="menu-item" data-cm="play">Play now</button>
      <button class="menu-item" data-cm="play-next">Play next</button>
      <button class="menu-item" data-cm="queue">Add to queue</button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-cm="like">${liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}</button>
      <button class="menu-item" data-cm="add-pl">Add to playlist…</button>
      ${t.fileRef ? `<button class="menu-item" data-cm="save-r2">Save to Cloud</button>` : ''}
      ${playlistId ? `<button class="menu-item danger" data-cm="remove-pl">Remove from this playlist</button>` : ''}
      <div class="menu-sep"></div>
      <button class="menu-item" data-cm="lyrics">View lyrics</button>
      ${ar.id !== 'local' ? `<button class="menu-item" data-cm="artist">Go to artist (${esc(arName)})</button>` : ''}
      ${al.id !== 'local-al' ? `<button class="menu-item" data-cm="album">Go to album (${esc(alName)})</button>` : ''}
      ${t.folderId ? `<button class="menu-item" data-cm="folder">Open folder (${esc(t.folderName || 'Folder')})</button>` : ''}
      <button class="menu-item" data-cm="copy">Copy song info</button>
    `;
    contextMenuEl.classList.remove('hidden');
    const cr = contextMenuEl.getBoundingClientRect();
    contextMenuEl.style.left = Math.min(x, window.innerWidth - cr.width - 10) + 'px';
    contextMenuEl.style.top = Math.min(y, window.innerHeight - cr.height - 10) + 'px';

    contextMenuEl.querySelectorAll('[data-cm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.cm;
        if (act === 'play') loadTrackById(trackId, { autoplay: true });
        else if (act === 'play-next') addToQueue(trackId, true);
        else if (act === 'queue') addToQueue(trackId, false);
        else if (act === 'like') toggleLike(trackId);
        else if (act === 'add-pl') openAddToPlaylistModal(trackId);
        else if (act === 'save-r2' && t.fileRef) saveLocalTrackToR2(t);
        else if (act === 'remove-pl' && playlistId) {
          const pl = getPlaylist(playlistId);
          if (pl) {
            pl.trackIds = pl.trackIds.filter(id => id !== trackId);
            saveState();
            renderMainView();
            renderLibrary();
            toast(`Removed "${t.title}" from "${pl.name}"`);
          }
        } else if (act === 'lyrics') {
          loadTrackById(trackId, { autoplay: audio.isPlaying });
          runtime.rightPanelOpen = false;
          openRightPanel('lyrics');
        } else if (act === 'artist' && ar.id !== 'local') navigate({ view: 'artist', id: ar.id });
        else if (act === 'album' && al.id !== 'local-al') navigate({ view: 'album', id: al.id });
        else if (act === 'folder' && t.folderId) navigate({ view: 'local', folderId: t.folderId });
        else if (act === 'copy') {
          navigator.clipboard?.writeText(`${t.title} — ${arName}`).catch(() => {});
          toast('Copied song info to clipboard', 'success');
        }
        hideOverlays();
      });
    });
  }

  // =========================================================================
  // Local Audio Files & Computer Folder Detection (Live API + Fallbacks)
  // =========================================================================
  const AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a|m4b|flac|aac|opus|webm|wma|amr|3gp|mpga|oga|aiff)$/i;
  const FOLDER_DB_NAME = 'spotify_clone_local_folders_v1';
  const FOLDER_STORE_NAME = 'handles';

  function isAudioFile(file) {
    if (!file) return false;
    return (file.type && file.type.startsWith('audio/')) || AUDIO_EXT_RE.test(file.name || '');
  }

  // IndexedDB store for persisting FileSystemDirectoryHandle across reloads
  const FolderHandleStore = {
    _open() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error('IndexedDB unavailable'));
          return;
        }
        const req = indexedDB.open(FOLDER_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(FOLDER_STORE_NAME)) {
            db.createObjectStore(FOLDER_STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async getAll() {
      try {
        const db = await this._open();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(FOLDER_STORE_NAME, 'readonly');
          const req = tx.objectStore(FOLDER_STORE_NAME).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      } catch (e) {
        return [];
      }
    },
    async put(record) {
      try {
        const db = await this._open();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(FOLDER_STORE_NAME, 'readwrite');
          tx.objectStore(FOLDER_STORE_NAME).put(record);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } catch (e) {
        // Ignore storage errors (private mode / restricted origin)
      }
    },
    async remove(id) {
      try {
        const db = await this._open();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(FOLDER_STORE_NAME, 'readwrite');
          tx.objectStore(FOLDER_STORE_NAME).delete(id);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } catch (e) {}
    }
  };

  // IndexedDB store for persisting local audio File blobs added to playlists or liked
  const LOCAL_TRACK_DB_NAME = 'noappmusic_local_tracks_v1';
  const LOCAL_TRACK_STORE_NAME = 'tracks';
  const LocalTrackStore = {
    _open() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error('IndexedDB unavailable'));
          return;
        }
        const req = indexedDB.open(LOCAL_TRACK_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(LOCAL_TRACK_STORE_NAME)) {
            db.createObjectStore(LOCAL_TRACK_STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async getAll() {
      try {
        const db = await this._open();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(LOCAL_TRACK_STORE_NAME, 'readonly');
          const req = tx.objectStore(LOCAL_TRACK_STORE_NAME).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      } catch (e) {
        return [];
      }
    },
    async put(record) {
      try {
        const db = await this._open();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(LOCAL_TRACK_STORE_NAME, 'readwrite');
          tx.objectStore(LOCAL_TRACK_STORE_NAME).put(record);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } catch (e) {}
    }
  };

  async function restoreSavedLocalTracks() {
    const records = await LocalTrackStore.getAll();
    if (!records.length) return;
    let restored = 0;
    records.forEach(rec => {
      if (!rec || !rec.id || !rec.file) return;
      if (localTracks.some(t => t.id === rec.id)) return;
      const meta = savedLocalTrackMap.get(rec.id);
      if (!meta) return;
      const url = URL.createObjectURL(rec.file);
      const entry = Object.assign({}, meta, {
        localUrl: url,
        fileRef: rec.file,
        isSavedLocal: true
      });
      localTracks.push(entry);
      restored++;
    });
    if (restored > 0) {
      renderLibrary();
      if (['local', 'playlist', 'liked'].includes(currentRoute().view)) renderMainView();
    }
  }

  function makeFolderCover(name, seedOffset = 0) {
    const cacheKey = `${name}|${seedOffset}`;
    if (folderCoverCache.has(cacheKey)) return folderCoverCache.get(cacheKey);
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash) + name.charCodeAt(i);
    const sw = DATA.PLAYLIST_COLOR_SWATCHES[Math.abs(hash + seedOffset) % DATA.PLAYLIST_COLOR_SWATCHES.length];
    const uri = DATA.makeCover({
      ...sw,
      title: name.slice(0, 13),
      subtitle: 'Local Folder',
      seed: (Math.abs(hash) % 700) + 50
    });
    if (folderCoverCache.size > 300) {
      const firstKey = folderCoverCache.keys().next().value;
      folderCoverCache.delete(firstKey);
    }
    folderCoverCache.set(cacheKey, uri);
    return uri;
  }

  function parseAudioMetadata(file, relativePath, rootFolderName) {
    const baseName = (file.name || 'Track').replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
    const cleaned = baseName.replace(/^\d{1,3}\s*[-.)]\s+/, '').trim() || baseName;

    let artistName = 'Local Artist';
    let title = cleaned;
    const dashParts = cleaned.split(/\s+-\s+/);
    if (dashParts.length >= 2 && dashParts[0].length <= 48) {
      artistName = dashParts[0].trim();
      title = dashParts.slice(1).join(' - ').trim() || cleaned;
    }

    // Derive subfolder path relative to root folder
    const normPath = (relativePath || file.name || '').replace(/\\/g, '/');
    const segments = normPath.split('/').filter(Boolean);
    const dirSegments = segments.slice(0, -1);
    const subfolder = dirSegments.length ? dirSegments.join(' / ') : 'Root';
    const immediateFolder = dirSegments.length ? dirSegments[dirSegments.length - 1] : (rootFolderName || 'Local Files');

    return {
      title,
      artistName,
      albumName: immediateFolder,
      subfolder,
      relativePath: normPath
    };
  }

  // Probe durations in small batches to stay smooth on large folders
  const durationProbeQueue = [];
  let activeProbes = 0;
  let durationRefreshTimer = null;

  function scheduleDurationProbe(entry) {
    durationProbeQueue.push(entry);
    pumpDurationProbes();
  }

  function pumpDurationProbes() {
    while (activeProbes < 4 && durationProbeQueue.length > 0) {
      const entry = durationProbeQueue.shift();
      if (!entry || !entry.localUrl || !localTracks.includes(entry)) continue;
      activeProbes++;
      const probe = new Audio();
      probe.preload = 'metadata';
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        activeProbes = Math.max(0, activeProbes - 1);
        probe.removeAttribute('src');
        probe.load();
        if (durationRefreshTimer) clearTimeout(durationRefreshTimer);
        durationRefreshTimer = setTimeout(() => {
          if (['local', 'home'].includes(currentRoute().view)) renderMainView();
          if (runtime.currentTrackId === entry.id) updatePlayerUI();
        }, 120);
        pumpDurationProbes();
      };
      probe.addEventListener('loadedmetadata', () => {
        if (isFinite(probe.duration) && probe.duration > 0) {
          entry.duration = Math.round(probe.duration);
        }
        finish();
      }, { once: true });
      probe.addEventListener('error', finish, { once: true });
      probe.src = entry.localUrl;
    }
  }

  // Background metadata extraction via Web Worker (reads only first 64 KB header slice)
  function scheduleTrackMetadata(entry, priority = 0) {
    if (!entry || entry._metaParsed || entry._metaScheduled || !metadataWorker || !metaScanQueue) return;
    entry._metaScheduled = true;
    metaScanQueue.enqueue(async () => {
      if (entry._metaParsed) return;
      let file = entry.fileRef || null;
      if (!file && entry.fileHandle && SCANNER) {
        file = await SCANNER.resolveTrackFile(entry);
      }
      if (!file) {
        entry._metaScheduled = false;
        return;
      }
      const meta = await metadataWorker.parseFileHeader(file, entry.id);
      entry._metaParsed = true;
      if (meta) {
        if (meta.title) entry.title = meta.title;
        if (meta.artistName) entry.artistName = meta.artistName;
        if (meta.albumName) entry.albumName = meta.albumName;
        if (meta.genre) entry.genre = meta.genre;
        if (meta.year) entry.year = meta.year;
        if (runtime.currentTrackId === entry.id) updatePlayerUI();
        if (SCANNER && SCANNER.MusicIndexDB) {
          SCANNER.MusicIndexDB.putBulk('metadata', [{
            id: entry.id,
            fingerprint: entry.fingerprint || '',
            title: entry.title,
            artistName: entry.artistName,
            albumName: entry.albumName,
            genre: entry.genre,
            year: entry.year || '',
            duration: entry.duration || 0
          }]);
        }
      }
    }, priority);
  }

  function createLightweightTrackEntry({ file, fileName, relativePath, folder, rootId, fileHandle }) {
    const pseudoFile = file || { name: fileName || 'Track', size: 0, lastModified: 0 };
    const meta = parseAudioMetadata(pseudoFile, relativePath, folder ? folder.name : 'Local Files');
    const resolvedRootId = rootId || (folder && (folder.rootId || folder.id)) || 'picker';
    const normRel = meta.relativePath || fileName || pseudoFile.name;
    const id = (SCANNER && resolvedRootId)
      ? SCANNER.makeStableTrackId(resolvedRootId, normRel)
      : uid('loc');
    const fileSize = file ? file.size : 0;
    const lastModified = file ? (file.lastModified || 0) : 0;
    const fingerprint = SCANNER ? SCANNER.makeFileFingerprint(fileSize, lastModified) : `${fileSize}:${lastModified}`;
    const entry = {
      id,
      title: meta.title,
      artistId: 'local',
      artistName: meta.artistName,
      albumId: 'local-al',
      albumName: meta.albumName,
      rootId: resolvedRootId,
      folderId: folder ? folder.id : null,
      folderName: folder ? folder.name : 'Local Files',
      subfolder: meta.subfolder,
      relativePath: normRel,
      fileName: fileName || pseudoFile.name,
      fileSize,
      lastModified,
      fingerprint,
      fileKey: `${(fileName || pseudoFile.name).replace(/\\/g, '/')}|${fingerprint}`,
      duration: 0,
      plays: 0,
      genre: 'Local',
      explicit: false,
      color: '#10b981',
      // Use lightweight shared cover during scan to avoid generating 10k-100k SVG data URIs
      cover: (folder && folder.cover) ? folder.cover : DEFAULT_LOCAL_COVER,
      type: 'track',
      // Lazy URL creation: blob URLs are created on-demand via objectUrlLRU when played
      localUrl: '',
      fileRef: file || null,
      fileHandle: fileHandle || null,
      _metaParsed: false,
      _metaScheduled: false,
      lyrics: [{ time: 0, text: `♪ Playing from ${folder ? folder.name : 'Local Files'} — open Visualizer for live spectrum! ♪` }]
    };
    return entry;
  }

  function createLocalTrackEntry(file, relativePath, folder) {
    const entry = createLightweightTrackEntry({
      file,
      fileName: file.name,
      relativePath,
      folder,
      rootId: folder ? (folder.rootId || folder.id) : 'loose'
    });
    // For loose single-file imports, create an immediate LRU-managed blob URL and probe duration
    try {
      const url = URL.createObjectURL(file);
      entry.localUrl = url;
      if (objectUrlLRU) objectUrlLRU.set(entry.id, url, false);
    } catch (e) {}
    scheduleDurationProbe(entry);
    scheduleTrackMetadata(entry, 10);
    return entry;
  }

  function revokeTrackBlob(track) {
    if (!track) return;
    if (objectUrlLRU) {
      objectUrlLRU.revoke(track.id);
    } else if (track.localUrl && track.localUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(track.localUrl);
      } catch (e) {}
    }
    track.localUrl = '';
  }

  function upsertFolderTracks(folder, fileItems) {
    // fileItems: Array<{ file: File, relativePath: string }>
    const existingByKey = new Map();
    folder.trackIds.forEach(id => {
      const t = localTracks.find(x => x.id === id);
      if (t && t.fileKey) existingByKey.set(t.fileKey, t);
    });

    const keptKeys = new Set();
    const newTrackIds = [];
    const subfolderSet = new Set();
    let added = 0;

    // Sort naturally by relativePath for album/track order
    fileItems.sort((a, b) => a.relativePath.localeCompare(b.relativePath, undefined, { numeric: true, sensitivity: 'base' }));

    fileItems.forEach(({ file, relativePath }) => {
      const key = `${relativePath.replace(/\\/g, '/')}|${file.size}|${file.lastModified || 0}`;
      keptKeys.add(key);
      if (existingByKey.has(key)) {
        const existing = existingByKey.get(key);
        newTrackIds.push(existing.id);
        if (existing.subfolder) subfolderSet.add(existing.subfolder);
      } else {
        const entry = createLocalTrackEntry(file, relativePath, folder);
        localTracks.push(entry);
        newTrackIds.push(entry.id);
        if (entry.subfolder) subfolderSet.add(entry.subfolder);
        added++;
      }
    });

    // Clean up deleted tracks from this folder
    let removed = 0;
    const oldIds = folder.trackIds.slice();
    oldIds.forEach(id => {
      if (!newTrackIds.includes(id)) {
        const idx = localTracks.findIndex(t => t.id === id);
        if (idx >= 0) {
          revokeTrackBlob(localTracks[idx]);
          localTracks.splice(idx, 1);
          removed++;
        }
      }
    });

    folder.trackIds = newTrackIds;
    folder.subfolders = Array.from(subfolderSet).sort((a, b) => (a === 'Root' ? -1 : b === 'Root' ? 1 : a.localeCompare(b)));
    folder.needsPermission = false;
    folder.lastScanned = Date.now();
    if (!folder.cover) folder.cover = makeFolderCover(folder.name);

    return { added, removed, total: newTrackIds.length };
  }

  const SKIP_SCAN_DIRS = new Set([
    '.git', '.thumbnails', '.cache', '.trash', '.trashed', 'node_modules',
    '__macosx', '$recycle.bin', 'system volume information', 'lost+found',
    'android/data', 'android/obb'
  ]);

  let activeScanState = null;
  let scanHideTimer = null;

  function ensureScanBannerEl() {
    let el = document.getElementById('scanProgressBanner');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'scanProgressBanner';
    el.className = 'scan-progress-banner hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `
      <div class="scan-progress-head">
        <div>
          <div class="scan-progress-title" id="scanBannerTitle">Scanning music…</div>
          <div class="scan-progress-stats" id="scanBannerStats">0 songs • 0 folders</div>
        </div>
        <button type="button" class="scan-progress-btn" id="scanBannerActionBtn">Stop</button>
      </div>
      <div class="scan-progress-track">
        <div class="scan-progress-fill indeterminate" id="scanBannerFill"></div>
      </div>
      <div class="scan-progress-path" id="scanBannerPath">Starting scan…</div>
    `;
    document.body.appendChild(el);
    el.querySelector('#scanBannerActionBtn').addEventListener('click', () => {
      if (activeScanState && !activeScanState.done) {
        activeScanState.cancelled = true;
        if (dirScanQueue) dirScanQueue.cancelAll();
        if (metaScanQueue) metaScanQueue.cancelAll();
        if (metadataWorker) metadataWorker.cancelAll();
        updateScanBanner({ title: 'Stopping scan…' });
      } else {
        hideScanBanner();
      }
    });
    return el;
  }

  function updateScanBanner(info) {
    if (scanHideTimer) {
      clearTimeout(scanHideTimer);
      scanHideTimer = null;
    }
    const el = ensureScanBannerEl();
    el.classList.remove('hidden');
    if (info.title != null) el.querySelector('#scanBannerTitle').textContent = info.title;
    if (info.stats != null) el.querySelector('#scanBannerStats').textContent = info.stats;
    if (info.path != null) el.querySelector('#scanBannerPath').textContent = info.path;
    const fill = el.querySelector('#scanBannerFill');
    const btn = el.querySelector('#scanBannerActionBtn');
    if (typeof info.pct === 'number' && isFinite(info.pct)) {
      fill.classList.remove('indeterminate');
      fill.style.width = `${Math.max(2, Math.min(100, info.pct)).toFixed(1)}%`;
    } else if (info.done) {
      fill.classList.remove('indeterminate');
      fill.style.width = '100%';
    } else {
      fill.classList.add('indeterminate');
      fill.style.width = '';
    }
    if (btn) btn.textContent = info.done ? 'Close' : 'Stop';
  }

  function hideScanBanner() {
    if (scanHideTimer) {
      clearTimeout(scanHideTimer);
      scanHideTimer = null;
    }
    const el = document.getElementById('scanProgressBanner');
    if (el) el.classList.add('hidden');
  }

  function getOrCreateIndexedFolder(rootId, dirPath, folderName, options = {}) {
    let folder = libraryIndex ? libraryIndex.getFolderByKey(rootId, dirPath) : localFolders.find(f => f.rootId === rootId && f.dirPath === dirPath && f.source !== 'server');
    if (!folder) {
      const id = (SCANNER && rootId) ? SCANNER.makeStableFolderId(rootId, dirPath) : uid('fld');
      folder = {
        id,
        rootId,
        name: folderName,
        dirPath,
        handle: options.handle || null,
        trackIds: [],
        subfolders: [],
        source: options.source || 'picker',
        needsPermission: false,
        cover: makeFolderCover(dirPath),
        lastScanned: Date.now()
      };
      localFolders.unshift(folder);
      if (libraryIndex) libraryIndex.registerFolder(folder);
    } else if (options.handle && !folder.handle) {
      folder.handle = options.handle;
    }
    return folder;
  }

  function addSingleScannedTrack(file, relativePath, options = {}) {
    const rootId = options.rootId || options.source || 'picker';
    const { dirPath, folderName, fileName } = splitDirAndFile(relativePath, options.rootName || 'Local Folder');
    const folder = getOrCreateIndexedFolder(rootId, dirPath, folderName, options);

    const fileSize = file ? file.size : 0;
    const lastModified = file ? (file.lastModified || 0) : 0;
    const fingerprint = SCANNER ? SCANNER.makeFileFingerprint(fileSize, lastModified) : `${fileSize}:${lastModified}`;
    const key = `${fileName.replace(/\\/g, '/')}|${fingerprint}`;

    // O(1) per-folder deduplication + stable path lookup
    const existingByKey = libraryIndex
      ? libraryIndex.getTrackByFolderAndKey(folder.id, key)
      : localTracks.find(t => t.folderId === folder.id && t.fileKey === key);
    if (existingByKey) {
      if (file && !existingByKey.fileRef) existingByKey.fileRef = file;
      if (options.fileHandle && !existingByKey.fileHandle) existingByKey.fileHandle = options.fileHandle;
      return { folder, track: existingByKey, added: false, modified: false };
    }

    const normRel = String(relativePath || fileName).replace(/\\/g, '/');
    const stableId = libraryIndex ? libraryIndex.getTrackIdByPath(rootId, normRel) : null;
    if (stableId) {
      const existingByPath = libraryIndex.getTrackById(stableId);
      if (existingByPath) {
        // Modified file at the same path: update fingerprint & invalidate cached metadata
        const prevKey = existingByPath.fileKey;
        const modified = Boolean(file && existingByPath.fingerprint && existingByPath.fingerprint !== fingerprint);
        if (file) {
          existingByPath.fileRef = file;
          existingByPath.fileSize = fileSize;
          existingByPath.lastModified = lastModified;
          existingByPath.fingerprint = fingerprint;
          existingByPath.fileKey = key;
        }
        if (options.fileHandle) existingByPath.fileHandle = options.fileHandle;
        if (modified) {
          existingByPath._metaParsed = false;
          existingByPath._metaScheduled = false;
          if (libraryIndex) {
            const km = libraryIndex.folderTrackKeys.get(folder.id);
            if (km && prevKey) km.delete(prevKey);
            libraryIndex.registerTrack(existingByPath);
          }
          scheduleTrackMetadata(existingByPath, 5);
        }
        return { folder, track: existingByPath, added: false, modified };
      }
    }

    const entry = createLightweightTrackEntry({
      file,
      fileName,
      relativePath: normRel,
      folder,
      rootId,
      fileHandle: options.fileHandle || null
    });
    localTracks.push(entry);
    folder.trackIds.push(entry.id);
    if (libraryIndex) libraryIndex.registerTrack(entry);
    if (entry.subfolder && !folder.subfolders.includes(entry.subfolder)) {
      folder.subfolders.push(entry.subfolder);
    }
    folder.needsPermission = false;
    folder.lastScanned = Date.now();
    return { folder, track: entry, added: true, modified: false };
  }

  function serializeFolderForIndex(folder) {
    return {
      id: folder.id,
      rootId: folder.rootId || folder.id,
      name: folder.name,
      dirPath: folder.dirPath || folder.name,
      source: folder.source || 'handle',
      trackCount: folder.trackIds.length,
      lastScanned: folder.lastScanned || Date.now()
    };
  }

  function serializeTrackForIndex(track) {
    return {
      id: track.id,
      rootId: track.rootId || '',
      folderId: track.folderId || '',
      folderName: track.folderName || '',
      relativePath: track.relativePath || '',
      fileName: track.fileName || '',
      fileSize: track.fileSize || 0,
      lastModified: track.lastModified || 0,
      fingerprint: track.fingerprint || '',
      title: track.title || '',
      artistName: track.artistName || 'Local Artist',
      albumName: track.albumName || '',
      genre: track.genre || 'Local',
      duration: track.duration || 0,
      fileHandle: track.fileHandle || null
    };
  }

  async function persistScannedBatch(folders, tracks) {
    if (!SCANNER || !SCANNER.MusicIndexDB) return;
    const bulkSize = scannerConfig.idbBulkSize || 250;
    if (folders && folders.length) {
      await SCANNER.MusicIndexDB.putBulk('folders', folders.map(serializeFolderForIndex));
    }
    if (tracks && tracks.length) {
      for (let i = 0; i < tracks.length; i += bulkSize) {
        const slice = tracks.slice(i, i + bulkSize).map(serializeTrackForIndex);
        await SCANNER.MusicIndexDB.putBulk('tracks', slice);
      }
    }
  }

  async function collectFilesFromHandle(dirHandle, prefix, out, opts = {}) {
    const signal = opts.signal || null;
    if (signal && signal.cancelled) return;
    const subdirs = [];
    for await (const [name, entry] of dirHandle.entries()) {
      if (signal && signal.cancelled) return;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (entry.kind === 'file') {
        if (opts.onFileSeen) opts.onFileSeen(rel);
        // Fast extension pre-filter avoids expensive getFile() calls on images/videos/docs
        if (!AUDIO_EXT_RE.test(name)) continue;
        try {
          const file = await entry.getFile();
          if (isAudioFile(file)) {
            const item = { file, relativePath: rel };
            out.push(item);
            if (opts.onAudioFound) opts.onAudioFound(item);
          }
        } catch (e) {
          // Skip unreadable files gracefully
        }
      } else if (entry.kind === 'directory') {
        const lowerName = name.toLowerCase();
        const lowerRel = rel.toLowerCase();
        if (SKIP_SCAN_DIRS.has(lowerName) || SKIP_SCAN_DIRS.has(lowerRel)) continue;
        subdirs.push({ handle: entry, rel });
      }
    }
    // Scan subdirectories in bounded parallel batches for much faster mobile traversal
    const CONCURRENCY = 5;
    for (let i = 0; i < subdirs.length; i += CONCURRENCY) {
      if (signal && signal.cancelled) return;
      const batch = subdirs.slice(i, i + CONCURRENCY);
      await Promise.all(
        batch.map(d =>
          collectFilesFromHandle(d.handle, d.rel, out, opts).catch(() => {})
        )
      );
    }
  }

  function splitDirAndFile(fullPath, fallbackFolder = 'Local Folder') {
    const clean = String(fullPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = clean.split('/').filter(Boolean);
    if (parts.length <= 1) {
      return {
        dirPath: fallbackFolder,
        folderName: fallbackFolder,
        fileName: parts[0] || clean || 'track'
      };
    }
    const fileName = parts[parts.length - 1];
    const dirParts = parts.slice(0, -1);
    return {
      dirPath: dirParts.join(' / '),
      folderName: dirParts[dirParts.length - 1],
      fileName
    };
  }

  function importItemsGroupedByPath(items, options = {}) {
    const source = options.source || 'picker';
    const rootName = options.rootName || 'Local Folder';
    const groups = new Map();

    items.forEach(({ file, relativePath }) => {
      const { dirPath, folderName, fileName } = splitDirAndFile(relativePath, rootName);
      if (!groups.has(dirPath)) {
        groups.set(dirPath, { folderName, items: [] });
      }
      groups.get(dirPath).items.push({ file, relativePath: fileName });
    });

    const touchedFolders = [];
    let totalSongs = 0;
    let totalAdded = 0;
    const sortedPaths = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    sortedPaths.forEach(dirPath => {
      const group = groups.get(dirPath);
      let folder = localFolders.find(f => f.dirPath === dirPath && f.source !== 'server');
      if (!folder) {
        folder = {
          id: uid('fld'),
          name: group.folderName,
          dirPath,
          handle: options.handle || null,
          trackIds: [],
          subfolders: [],
          source,
          needsPermission: false,
          cover: makeFolderCover(dirPath),
          lastScanned: Date.now()
        };
        localFolders.unshift(folder);
      } else if (options.handle && !folder.handle) {
        folder.handle = options.handle;
      }
      const stats = upsertFolderTracks(folder, group.items);
      totalSongs += stats.total;
      totalAdded += stats.added;
      touchedFolders.push(folder);
    });

    return { touchedFolders, folderCount: touchedFolders.length, totalSongs, totalAdded };
  }

  async function scanFolderHandle(folder, options = {}) {
    const rootId = folder.rootId || folder.id;
    const rootLabel = folder.name || (folder.handle && folder.handle.name) || 'Music Folder';
    const scanGen = ++scanGenerationCounter;
    const startWall = performance.now();
    const signal = { cancelled: false, done: false, gen: scanGen };

    // Cancel any previous running scan cleanly
    if (activeScanState && !activeScanState.done) {
      activeScanState.cancelled = true;
    }
    if (dirScanQueue) dirScanQueue.cancelAll();
    activeScanState = signal;

    if (SCANNER) SCANNER.perfMark('scan-start');

    const touchedFolderIds = new Set();
    const touchedFoldersMap = new Map();
    const discoveredTrackIds = new Set();
    const pendingPersistTracks = [];
    let seenCount = 0;
    let foundCount = 0;
    let addedCount = 0;
    let modifiedCount = 0;
    let failedCount = 0;
    let hadErrors = false;
    let lastRender = 0;
    let lastBannerTick = 0;

    if (!options.silent) {
      updateScanBanner({
        title: `Scanning "${rootLabel}"…`,
        stats: '0 songs • 0 folders • 0 checked',
        path: rootLabel,
        done: false
      });
    }

    const flushUI = (force = false) => {
      if (options.silent) return;
      const now = performance.now();
      if (!force && now - lastRender < scannerConfig.renderBatchMs) return;
      lastRender = now;
      renderLibrary();
      const v = currentRoute().view;
      if (v === 'local' || v === 'home') renderMainView();
    };

    const flushBanner = (currentPath, force = false) => {
      if (options.silent) return;
      const now = performance.now();
      if (!force && now - lastBannerTick < scannerConfig.progressBatchMs) return;
      lastBannerTick = now;
      const elapsedSec = Math.max(0.1, (now - startWall) / 1000);
      const rate = Math.round(seenCount / elapsedSec);
      updateScanBanner({
        stats: `${foundCount} song${foundCount === 1 ? '' : 's'} • ${touchedFolderIds.size} folder${touchedFolderIds.size === 1 ? '' : 's'} • ${rate}/s`,
        path: currentPath || rootLabel
      });
    };

    // Global bounded directory queue (non-recursive Promise.all, zero batch barriers, zero deadlocks)
    const dirWork = [];
    let pendingDirs = 0;
    let resolveAllDirs = null;
    const allDirsDone = new Promise(resolve => { resolveAllDirs = resolve; });

    const scheduleDir = (dirHandle, prefix) => {
      if (signal.cancelled || scanGen !== scanGenerationCounter) return;
      pendingDirs++;
      const runDir = async () => {
        if (signal.cancelled || scanGen !== scanGenerationCounter) return;
        try {
          for await (const [name, entry] of dirHandle.entries()) {
            if (signal.cancelled || scanGen !== scanGenerationCounter) break;
            const rel = prefix ? `${prefix}/${name}` : name;
            if (entry.kind === 'file') {
              seenCount++;
              // Fast extension pre-filter — NO getFile() during discovery!
              if (!(SCANNER ? SCANNER.isAudioFileName(name) : AUDIO_EXT_RE.test(name))) {
                if (seenCount % 40 === 0) flushBanner(`${rootLabel}/${rel}`);
                continue;
              }
              const prefixedRel = `${rootLabel}/${rel}`;
              // Lazy track record: stores fileHandle without calling expensive getFile()
              const res = addSingleScannedTrack(null, prefixedRel, {
                rootId,
                source: 'handle',
                rootName: rootLabel,
                handle: folder.handle,
                fileHandle: entry
              });
              foundCount++;
              discoveredTrackIds.add(res.track.id);
              if (res.added) {
                addedCount++;
                pendingPersistTracks.push(res.track);
              }
              if (res.modified) modifiedCount++;
              touchedFolderIds.add(res.folder.id);
              touchedFoldersMap.set(res.folder.id, res.folder);
              if (foundCount === 1 && SCANNER) SCANNER.perfMark('first-song');
              flushBanner(res.folder.dirPath || rootLabel, foundCount === 1);
              flushUI(foundCount === 1);
              // Persist in background chunks so huge scans don't lose progress
              if (pendingPersistTracks.length >= scannerConfig.idbBulkSize) {
                const chunk = pendingPersistTracks.splice(0, pendingPersistTracks.length);
                persistScannedBatch(null, chunk);
              }
            } else if (entry.kind === 'directory') {
              const skip = SCANNER ? SCANNER.shouldSkipDir(name, rel) : SKIP_SCAN_DIRS.has(name.toLowerCase());
              if (!skip) scheduleDir(entry, rel);
            }
          }
        } catch (e) {
          failedCount++;
          hadErrors = true;
        } finally {
          pendingDirs--;
          if (pendingDirs === 0 && resolveAllDirs) resolveAllDirs();
        }
      };
      if (dirScanQueue) {
        dirWork.push(dirScanQueue.enqueue(runDir, 0));
      } else {
        dirWork.push(runDir());
      }
    };

    scheduleDir(folder.handle, '');
    await allDirsDone;

    if (scanGen !== scanGenerationCounter) {
      return { added: 0, removed: 0, total: 0, cancelled: true };
    }

    signal.done = true;
    if (SCANNER) {
      SCANNER.perfMark('scan-end');
      SCANNER.perfMeasure('scan-total', 'scan-start', 'scan-end');
    }

    // Remove empty placeholder root folder if every song moved into unique path subfolders
    if (touchedFolderIds.size > 0 && !touchedFolderIds.has(folder.id) && folder.trackIds.length === 0) {
      const placeholderIdx = localFolders.findIndex(f => f.id === folder.id && f.trackIds.length === 0);
      if (placeholderIdx >= 0) {
        localFolders.splice(placeholderIdx, 1);
        if (libraryIndex) libraryIndex.unregisterFolder(folder.id);
      }
    }

    // Safe reconciliation: ONLY remove missing tracks if the scan completed cleanly without cancellation or errors
    let removedCount = 0;
    if (!signal.cancelled && !hadErrors && options.isRescan) {
      const removedIds = [];
      for (let i = localTracks.length - 1; i >= 0; i--) {
        const t = localTracks[i];
        if (t.rootId === rootId && !discoveredTrackIds.has(t.id)) {
          revokeTrackBlob(t);
          if (libraryIndex) libraryIndex.unregisterTrack(t);
          const fld = getFolder(t.folderId);
          if (fld) fld.trackIds = fld.trackIds.filter(id => id !== t.id);
          localTracks.splice(i, 1);
          removedIds.push(t.id);
          removedCount++;
        }
      }
      if (removedIds.length && SCANNER && SCANNER.MusicIndexDB) {
        SCANNER.MusicIndexDB.deleteBulk('tracks', removedIds);
      }
    }

    // Flush remaining tracks & folders to IndexedDB in bulk transactions
    persistScannedBatch(Array.from(touchedFoldersMap.values()), pendingPersistTracks);

    flushUI(true);
    if (!options.silent) {
      const elapsedSec = ((performance.now() - startWall) / 1000).toFixed(1);
      const summary = signal.cancelled
        ? `Scan stopped — ${foundCount} song${foundCount === 1 ? '' : 's'} ready to play`
        : `Scan complete in ${elapsedSec}s — ${foundCount} song${foundCount === 1 ? '' : 's'} in ${touchedFolderIds.size} folder${touchedFolderIds.size === 1 ? '' : 's'}`;
      updateScanBanner({
        title: summary,
        stats: `${foundCount} song${foundCount === 1 ? '' : 's'} • ${touchedFolderIds.size} folder${touchedFolderIds.size === 1 ? '' : 's'} • ${seenCount} checked`,
        path: signal.cancelled
          ? 'You can keep playing discovered songs or scan again.'
          : (removedCount ? `${addedCount} added, ${removedCount} removed.` : 'Grouped by unique folder path. Ready to play.'),
        done: true
      });
      scanHideTimer = setTimeout(hideScanBanner, 5000);
      toast(summary, foundCount ? 'success' : '');
    }

    if (options.autoplay && !audio.isPlaying && touchedFolderIds.size) {
      const firstId = Array.from(touchedFolderIds)[0];
      const first = getFolder(firstId);
      if (first && first.trackIds.length) {
        playContext(first.trackIds, first.trackIds[0], first.dirPath || first.name);
      }
    }
    return { added: addedCount, modified: modifiedCount, removed: removedCount, total: foundCount, failed: failedCount };
  }

  async function openLocalFolder() {
    if (runtime.serverMode) {
      await pickNativeServerFolder();
      return;
    }
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const handle = await window.showDirectoryPicker({ mode: 'read' });
        // Check if this exact folder is already connected
        let existing = null;
        for (const f of localFolders) {
          if (f.handle && typeof f.handle.isSameEntry === 'function') {
            try {
              if (await f.handle.isSameEntry(handle)) {
                existing = f;
                break;
              }
            } catch (e) {}
          }
        }
        const isRescan = !!existing;
        const folder = existing || {
          id: uid('fld'),
          name: handle.name || 'Music Folder',
          handle,
          trackIds: [],
          subfolders: [],
          source: 'handle',
          needsPermission: false,
          cover: makeFolderCover(handle.name || 'Music Folder'),
          lastScanned: Date.now()
        };
        if (!existing) {
          localFolders.unshift(folder);
          await FolderHandleStore.put({ id: folder.id, name: folder.name, handle });
        } else {
          folder.handle = handle;
        }
        navigate({ view: 'local', folderId: folder.id });
        await scanFolderHandle(folder, { isRescan, autoplay: !isRescan });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return; // User cancelled picker
        // Fall through to <input webkitdirectory> if API is blocked (e.g. file:// origin)
      }
    }
    $('localFolderInput').click();
  }

  async function reconnectFolder(folderId, autoplay = false) {
    const folder = getFolder(folderId);
    if (!folder || !folder.handle) return;
    try {
      let perm = 'prompt';
      if (typeof folder.handle.queryPermission === 'function') {
        perm = await folder.handle.queryPermission({ mode: 'read' });
      }
      if (perm !== 'granted' && typeof folder.handle.requestPermission === 'function') {
        perm = await folder.handle.requestPermission({ mode: 'read' });
      }
      if (perm === 'granted') {
        navigate({ view: 'local', folderId: folder.id });
        await scanFolderHandle(folder, { autoplay });
      } else {
        toast(`Permission denied for "${folder.name}"`, 'danger');
      }
    } catch (e) {
      toast(`Could not reconnect "${folder.name}". Try opening it again.`, 'danger');
    }
  }

  async function rescanFolder(folderId) {
    const folder = getFolder(folderId);
    if (!folder) return;
    if (folder.source === 'server') {
      try {
        const res = await fetch('/api/folders/rescan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: folder.id })
        });
        const data = await res.json();
        if (data && data.ok && data.folder) {
          const stats = syncServerFolder(data.folder);
          renderLibrary();
          renderMainView();
          toast(`Rescanned "${folder.name}": ${stats.added} added, ${stats.removed} removed (${stats.total} songs)`, stats.added ? 'success' : '');
        } else {
          toast((data && data.error) || 'Rescan failed', 'danger');
        }
      } catch (e) {
        toast('Could not reach local streaming server', 'danger');
      }
      return;
    }
    if (folder.source === 'mediastore') {
      const bridge = getNativeBridge();
      if (bridge && typeof bridge.scanMediaStore === 'function') {
        bridge.scanMediaStore();
        toast('Refreshing phone music library…');
      }
      return;
    }
    if (folder.source !== 'handle' || !folder.handle) {
      toast('Re-open this folder to refresh its songs');
      return;
    }
    if (folder.needsPermission) {
      await reconnectFolder(folderId, false);
      return;
    }
    try {
      await scanFolderHandle(folder, { isRescan: true });
    } catch (e) {
      folder.needsPermission = true;
      renderLibrary();
      renderMainView();
      toast(`Access expired for "${folder.name}". Click Reconnect to scan.`, 'danger');
    }
  }

  async function removeFolder(folderId) {
    const idx = localFolders.findIndex(f => f.id === folderId);
    if (idx < 0) return;
    const folder = localFolders[idx];
    if (folder.source === 'server') {
      try {
        await fetch('/api/folders/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: folder.id })
        });
      } catch (e) {}
    }
    const idSet = new Set(folder.trackIds);

    // Revoke Blob URLs and remove tracks owned by this folder
    for (let i = localTracks.length - 1; i >= 0; i--) {
      if (idSet.has(localTracks[i].id)) {
        if (runtime.currentTrackId === localTracks[i].id) {
          audio.pause();
        }
        revokeTrackBlob(localTracks[i]);
        if (libraryIndex) libraryIndex.unregisterTrack(localTracks[i]);
        localTracks.splice(i, 1);
      }
    }
    if (libraryIndex) libraryIndex.unregisterFolder(folderId);
    if (SCANNER && SCANNER.MusicIndexDB) {
      SCANNER.MusicIndexDB.deleteBulk('tracks', Array.from(idSet));
      SCANNER.MusicIndexDB.deleteBulk('folders', [folderId]);
    }
    localFolders.splice(idx, 1);
    await FolderHandleStore.remove(folderId);
    renderLibrary();
    toast(`Removed folder "${folder.name}"`);
    const r = currentRoute();
    if (r.view === 'local' && r.folderId === folderId) {
      navigate({ view: 'local' });
    } else if (r.view === 'local') {
      renderMainView();
    }
  }

  async function importFolderFromFileList(fileList) {
    const allFiles = Array.from(fileList || []);
    const files = allFiles.filter(isAudioFile);
    if (!files.length) {
      toast('No supported audio files found in that folder', 'danger');
      return;
    }

    const scanGen = ++scanGenerationCounter;
    if (activeScanState && !activeScanState.done) activeScanState.cancelled = true;
    const signal = { cancelled: false, done: false, gen: scanGen };
    activeScanState = signal;
    const touchedFolderIds = new Set();
    const touchedFoldersMap = new Map();
    const startWall = performance.now();
    let processed = 0;
    let added = 0;
    let lastRender = 0;
    let lastBanner = 0;
    let sliceStart = performance.now();
    const budgetMs = scannerConfig.sliceBudgetMs || 6;

    // Show the Local Files hub right away so songs stream in visibly
    navigate({ view: 'local' });
    updateScanBanner({
      title: `Scanning ${files.length} audio file${files.length === 1 ? '' : 's'}…`,
      stats: `0 / ${files.length} • 0 folders`,
      path: 'Preparing folder groups…',
      pct: 0,
      done: false
    });

    for (let i = 0; i < files.length; i++) {
      if (signal.cancelled || scanGen !== scanGenerationCounter) break;
      const file = files[i];
      const rel = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      const res = addSingleScannedTrack(file, rel, {
        rootId: 'picker',
        source: 'picker',
        rootName: 'Local Folder'
      });
      touchedFolderIds.add(res.folder.id);
      touchedFoldersMap.set(res.folder.id, res.folder);
      if (res.added) added++;
      processed++;

      const now = performance.now();
      if (i === 0 || now - lastRender >= scannerConfig.renderBatchMs) {
        lastRender = now;
        renderLibrary();
        if (currentRoute().view === 'local' || currentRoute().view === 'home') renderMainView();
      }
      if (i === 0 || now - lastBanner >= scannerConfig.progressBatchMs) {
        lastBanner = now;
        updateScanBanner({
          stats: `${processed} / ${files.length} songs • ${touchedFolderIds.size} folder${touchedFolderIds.size === 1 ? '' : 's'}`,
          path: rel,
          pct: (processed / files.length) * 100,
          done: false
        });
      }
      // Adaptive time-budget yielding (scheduler.yield() when available)
      if (now - sliceStart >= budgetMs) {
        if (SCANNER) await SCANNER.adaptiveYield();
        else await new Promise(r => setTimeout(r, 0));
        sliceStart = performance.now();
      }
    }

    if (scanGen !== scanGenerationCounter) return;
    signal.done = true;
    renderLibrary();
    if (currentRoute().view === 'local' || currentRoute().view === 'home') renderMainView();

    const elapsedSec = ((performance.now() - startWall) / 1000).toFixed(1);
    const summary = signal.cancelled
      ? `Scan stopped — ${processed} song${processed === 1 ? '' : 's'} ready`
      : `Found ${processed} song${processed === 1 ? '' : 's'} in ${touchedFolderIds.size} folder${touchedFolderIds.size === 1 ? '' : 's'} (${elapsedSec}s)`;
    updateScanBanner({
      title: summary,
      stats: `${processed} song${processed === 1 ? '' : 's'} • ${touchedFolderIds.size} folder${touchedFolderIds.size === 1 ? '' : 's'}`,
      path: `${added} new song${added === 1 ? '' : 's'} added. Tap any song to play.`,
      pct: 100,
      done: true
    });
    scanHideTimer = setTimeout(hideScanBanner, 5000);
    toast(summary, 'success');
  }

  function upsertLooseLocalFiles(fileList) {
    const files = Array.from(fileList || []).filter(isAudioFile);
    if (!files.length) return [];
    const selectedIds = [];
    files.forEach(file => {
      const key = `${file.name}|${file.size}|${file.lastModified || 0}`;
      const existing = localTracks.find(t => !t.folderId && t.fileKey === key);
      if (existing) {
        if (!existing.fileRef) existing.fileRef = file;
        selectedIds.push(existing.id);
      } else {
        const entry = createLocalTrackEntry(file, file.name, null);
        localTracks.unshift(entry);
        selectedIds.push(entry.id);
      }
    });
    return selectedIds;
  }

  function importLocalFiles(fileList) {
    const selectedIds = upsertLooseLocalFiles(fileList);
    if (!selectedIds.length) {
      toast('No supported audio files found', 'danger');
      return;
    }
    const firstId = selectedIds[0];
    const firstTrack = getTrack(firstId);
    renderLibrary();
    toast(
      selectedIds.length === 1
        ? `Playing "${firstTrack ? firstTrack.title : 'selected file'}"`
        : `Playing ${selectedIds.length} selected audio files`,
      'success'
    );
    loadTrackById(firstId, {
      contextTrackIds: selectedIds,
      contextName: selectedIds.length === 1 ? (firstTrack ? firstTrack.title : 'Selected File') : 'Selected Files',
      autoplay: true
    });
    navigate({ view: 'local' });
  }

  // Recursive drag-and-drop directory reader (supports webkitGetAsEntry + readEntries batching)
  function readDroppedEntry(entry, prefix, out) {
    return new Promise(resolve => {
      if (entry.isFile) {
        entry.file(file => {
          if (isAudioFile(file)) {
            out.push({ file, relativePath: prefix ? `${prefix}/${file.name}` : file.name });
          }
          resolve();
        }, () => resolve());
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const batch = [];
        const readAll = () => {
          reader.readEntries(async entries => {
            if (!entries.length) {
              for (const child of batch) {
                const nextPrefix = prefix ? `${prefix}/${child.name}` : child.name;
                await readDroppedEntry(child, child.isDirectory ? nextPrefix : prefix, out);
              }
              resolve();
              return;
            }
            batch.push(...entries);
            readAll();
          }, () => resolve());
        };
        readAll();
      } else {
        resolve();
      }
    });
  }

  async function handleGlobalDrop(dataTransfer) {
    const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
    const dirEntries = [];
    const looseFiles = [];

    // Try FileSystemEntry first to detect dropped folders reliably
    for (const item of items) {
      if (item.kind !== 'file') continue;
      if (typeof item.webkitGetAsEntry === 'function') {
        const entry = item.webkitGetAsEntry();
        if (entry && entry.isDirectory) {
          dirEntries.push({ entry, item });
          continue;
        }
      }
      const f = item.getAsFile ? item.getAsFile() : null;
      if (f && isAudioFile(f)) looseFiles.push(f);
    }

    if (!dirEntries.length) {
      importLocalFiles(looseFiles.length ? looseFiles : dataTransfer.files);
      return;
    }

    let lastFolder = null;
    for (const { entry, item } of dirEntries) {
      // Grab live handle if browser supports it (enables rescan + persistence!)
      let handle = null;
      if (typeof item.getAsFileSystemHandle === 'function') {
        try {
          const h = await item.getAsFileSystemHandle();
          if (h && h.kind === 'directory') handle = h;
        } catch (e) {}
      }

      const fileItems = [];
      await readDroppedEntry(entry, '', fileItems);
      if (!fileItems.length) {
        toast(`No supported audio files found in "${entry.name}"`);
        continue;
      }

      const folder = {
        id: uid('fld'),
        name: entry.name || 'Dropped Folder',
        handle,
        trackIds: [],
        subfolders: [],
        source: handle ? 'handle' : 'drop',
        needsPermission: false,
        cover: makeFolderCover(entry.name || 'Dropped Folder'),
        lastScanned: Date.now()
      };
      localFolders.unshift(folder);
      if (handle) {
        await FolderHandleStore.put({ id: folder.id, name: folder.name, handle });
      }
      const stats = upsertFolderTracks(folder, fileItems);
      const subCount = folder.subfolders.filter(s => s !== 'Root').length;
      toast(`Detected ${stats.total} song${stats.total === 1 ? '' : 's'} in "${folder.name}"${subCount ? ` (${subCount} subfolder${subCount === 1 ? '' : 's'})` : ''}`, 'success');
      lastFolder = folder;
    }

    if (looseFiles.length) {
      looseFiles.forEach(file => localTracks.push(createLocalTrackEntry(file, file.name, null)));
    }

    renderLibrary();
    if (lastFolder) {
      navigate({ view: 'local', folderId: lastFolder.id });
      if (lastFolder.trackIds.length) {
        playContext(lastFolder.trackIds, lastFolder.trackIds[0], lastFolder.name);
      }
    }
  }

  // =========================================================================
  // Zero-Upload Local Server Mode (Direct Disk Detection & HTTP Streaming)
  // =========================================================================
  function syncServerFolder(srvFolder) {
    let folder = localFolders.find(f => f.id === srvFolder.id);
    if (!folder) {
      folder = {
        id: srvFolder.id,
        name: srvFolder.name,
        dirPath: srvFolder.dirPath,
        handle: null,
        trackIds: [],
        subfolders: srvFolder.subfolders || [],
        source: 'server',
        needsPermission: false,
        cover: makeFolderCover(srvFolder.name),
        lastScanned: srvFolder.lastScanned || Date.now()
      };
      localFolders.push(folder);
    } else {
      folder.name = srvFolder.name;
      folder.dirPath = srvFolder.dirPath;
      folder.subfolders = srvFolder.subfolders || [];
      folder.needsPermission = false;
      folder.lastScanned = srvFolder.lastScanned || Date.now();
    }

    const oldIds = folder.trackIds.slice();
    const newTrackIds = [];
    const existingById = new Map(localTracks.map(t => [t.id, t]));
    let added = 0;

    (srvFolder.tracks || []).forEach(st => {
      newTrackIds.push(st.id);
      if (existingById.has(st.id)) {
        const cur = existingById.get(st.id);
        cur.title = st.title;
        cur.artistName = st.artistName;
        cur.albumName = st.albumName;
        cur.subfolder = st.subfolder;
        cur.relativePath = st.relativePath;
        cur.localUrl = st.streamUrl;
      } else {
        let seed = 0;
        for (let i = 0; i < st.title.length; i++) seed += st.title.charCodeAt(i);
        const entry = {
          id: st.id,
          title: st.title,
          artistId: 'local',
          artistName: st.artistName || 'Local Artist',
          albumId: 'local-al',
          albumName: st.albumName || srvFolder.name,
          folderId: folder.id,
          folderName: folder.name,
          subfolder: st.subfolder || 'Root',
          relativePath: st.relativePath || '',
          duration: 180,
          plays: 0,
          genre: 'Local',
          explicit: false,
          color: '#10b981',
          cover: DATA.makeCover({
            c1: '#065f46',
            c2: '#0f172a',
            c3: '#10b981',
            accent: '#6ee7b7',
            style: 'bars',
            title: (st.title || 'Track').slice(0, 13),
            subtitle: (srvFolder.name || 'On Disk').slice(0, 16),
            seed: (seed % 500) + 10
          }),
          type: 'track',
          localUrl: st.streamUrl,
          isStreamed: true,
          lyrics: [{ time: 0, text: `♪ Streaming directly from ${folder.name} — zero upload! ♪` }]
        };
        localTracks.push(entry);
        // Only auto-probe duration lazily on smaller folders so startup stays instant
        if ((srvFolder.tracks || []).length <= 120) {
          scheduleDurationProbe(entry);
        }
        added++;
      }
    });

    let removed = 0;
    const validSet = new Set(newTrackIds);
    oldIds.forEach(id => {
      if (!validSet.has(id)) {
        const idx = localTracks.findIndex(t => t.id === id);
        if (idx >= 0) {
          localTracks.splice(idx, 1);
          removed++;
        }
      }
    });

    folder.trackIds = newTrackIds;
    return { added, removed, total: newTrackIds.length };
  }

  async function loadServerFolders(silent = false) {
    try {
      const res = await fetch('/api/folders', { cache: 'no-store' });
      const data = await res.json();
      if (!data || !data.ok) return;
      (data.folders || []).forEach(f => syncServerFolder(f));
      renderLibrary();
      if (['local', 'home', 'settings'].includes(currentRoute().view)) renderMainView();
      if (!silent && data.folders && data.folders.length) {
        const total = data.folders.reduce((s, f) => s + (f.trackCount || 0), 0);
        toast(`Auto-detected ${total} song${total === 1 ? '' : 's'} in ${data.folders.length} computer folder${data.folders.length === 1 ? '' : 's'} (no upload!)`, 'success');
      }
    } catch (e) {}
  }

  async function rescanAllServerFolders() {
    if (!runtime.serverMode) return;
    try {
      const res = await fetch('/api/folders/rescan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.folders)) {
        data.folders.forEach(f => syncServerFolder(f));
        renderLibrary();
        renderMainView();
        const total = data.folders.reduce((s, f) => s + (f.trackCount || 0), 0);
        toast(`Rescanned ${data.folders.length} folder(s): ${total} songs ready`, 'success');
      }
    } catch (e) {
      toast('Could not rescan folders', 'danger');
    }
  }

  async function pickNativeServerFolder(initialDir = '') {
    if (runtime.pickingFolder) return;
    runtime.pickingFolder = true;
    const topBtn = $('openFolderTopBtn');
    const prevLabel = topBtn ? topBtn.querySelector('span')?.textContent : '';
    if (topBtn && topBtn.querySelector('span')) {
      topBtn.querySelector('span').textContent = 'Opening…';
    }
    toast('Opening folder picker…');
    try {
      const res = await fetch('/api/pick-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initialDir })
      });
      const data = await res.json();
      if (!res.ok || !data || !data.ok) {
        toast((data && data.error) || 'Could not open native picker — using in-app browser', 'danger');
        openServerFolderBrowser(initialDir);
        return;
      }
      if (data.cancelled) return;
      if (data.folder) {
        const stats = syncServerFolder(data.folder);
        closeModal();
        renderLibrary();
        navigate({ view: 'local', folderId: data.folder.id });
        if (stats.total > 0) {
          toast(`Streaming ${stats.total} song${stats.total === 1 ? '' : 's'} from "${data.folder.name}" (no upload!)`, 'success');
          playContext(data.folder.tracks.map(t => t.id), data.folder.tracks[0].id, data.folder.name);
        } else {
          toast(`Added "${data.folder.name}", but no supported audio files were found inside`);
        }
      }
    } catch (e) {
      toast('Could not open native folder picker — using in-app browser', 'danger');
      openServerFolderBrowser(initialDir);
    } finally {
      runtime.pickingFolder = false;
      if (topBtn && topBtn.querySelector('span') && prevLabel) {
        topBtn.querySelector('span').textContent = prevLabel;
      }
    }
  }

  async function openServerFolderBrowser(initialDir = '') {
    openModal(`
      <div class="modal-header">
        <h2>Browse Computer Folders</h2>
        <button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button>
      </div>
      <p style="font-size:12.5px;color:var(--text-secondary);margin-bottom:12px">
        Pick a folder directly on your computer — songs stream straight from disk with <strong>zero upload</strong>.
      </p>
      <div class="folder-browser-drives" id="fbDrives"></div>
      <div class="folder-browser-path-row">
        <input class="form-input" id="fbPathInput" placeholder="e.g. C:\\Users\\You\\Music" value="${esc(initialDir)}">
        <button class="btn-secondary" id="fbNativePickBtn" style="padding:0 14px;flex-shrink:0" title="Open native OS folder picker">Browse…</button>
        <button class="btn-secondary" id="fbGoBtn" style="padding:0 14px;flex-shrink:0">Go</button>
      </div>
      <div class="folder-browser-list" id="fbList">
        <div style="padding:18px;text-align:center;color:var(--text-secondary)">Loading folders…</div>
      </div>
      <div class="folder-browser-meta">
        <span id="fbAudioInfo">Scanning…</span>
        <span id="fbSubCount"></span>
      </div>
      <div class="modal-actions">
        <button class="btn-secondary" id="modalCancelBtn">Cancel</button>
        <button class="btn-primary" id="fbSelectBtn">Stream This Folder</button>
      </div>
    `);

    let currentDir = initialDir || '';

    async function loadDir(dir) {
      const listEl = $('fbList');
      const infoEl = $('fbAudioInfo');
      if (!listEl) return;
      try {
        const url = dir ? `/api/browse?dir=${encodeURIComponent(dir)}` : '/api/browse';
        const res = await fetch(url);
        const data = await res.json();
        if (!data || !data.ok) {
          infoEl.textContent = (data && data.error) || 'Could not open folder';
          listEl.innerHTML = `<div style="padding:18px;text-align:center;color:var(--danger)">${esc(infoEl.textContent)}</div>`;
          return;
        }
        currentDir = data.current;
        $('fbPathInput').value = currentDir;
        $('fbDrives').innerHTML = (data.drives || []).map(d =>
          `<button class="filter-pill ${currentDir.toLowerCase().startsWith(d.path.toLowerCase()) ? 'active' : ''}" data-fb-dir="${esc(d.path)}">${esc(d.name)}</button>`
        ).join('');
        infoEl.textContent = data.audioCount
          ? `${data.audioCount} audio file${data.audioCount === 1 ? '' : 's'} right here (+ subfolders will also be scanned)`
          : 'No audio files at top level (subfolders will still be scanned)';
        $('fbSubCount').textContent = `${data.folders.length} subfolder${data.folders.length === 1 ? '' : 's'}`;

        const rows = [];
        if (data.parent) {
          rows.push(`<button class="folder-browser-row" data-fb-dir="${esc(data.parent)}">⬆ <strong>.. (Parent folder)</strong></button>`);
        }
        data.folders.forEach(f => {
          rows.push(`<button class="folder-browser-row" data-fb-dir="${esc(f.path)}">${ICONS.folder}<span>${esc(f.name)}</span></button>`);
        });
        listEl.innerHTML = rows.join('') || '<div style="padding:18px;text-align:center;color:var(--text-secondary)">No subfolders here</div>';
      } catch (e) {
        infoEl.textContent = 'Error reading folders from server';
      }
    }

    const onBrowseClick = e => {
      const btn = e.target.closest('[data-fb-dir]');
      if (btn) loadDir(btn.dataset.fbDir);
    };
    $('fbDrives').addEventListener('click', onBrowseClick);
    $('fbList').addEventListener('click', onBrowseClick);
    $('fbNativePickBtn').addEventListener('click', () => pickNativeServerFolder($('fbPathInput').value.trim() || currentDir));
    $('fbGoBtn').addEventListener('click', () => loadDir($('fbPathInput').value.trim()));
    $('fbPathInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') loadDir($('fbPathInput').value.trim());
    });
    $('fbSelectBtn').addEventListener('click', async () => {
      const target = ($('fbPathInput').value || currentDir).trim();
      if (!target) return;
      $('fbSelectBtn').disabled = true;
      $('fbSelectBtn').textContent = 'Scanning…';
      try {
        const res = await fetch('/api/folders/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: target })
        });
        const data = await res.json();
        if (!data || !data.ok || !data.folder) {
          toast((data && data.error) || 'Could not scan folder', 'danger');
          $('fbSelectBtn').disabled = false;
          $('fbSelectBtn').textContent = 'Stream This Folder';
          return;
        }
        const stats = syncServerFolder(data.folder);
        closeModal();
        renderLibrary();
        navigate({ view: 'local', folderId: data.folder.id });
        if (stats.total > 0) {
          toast(`Streaming ${stats.total} song${stats.total === 1 ? '' : 's'} from "${data.folder.name}" (no upload!)`, 'success');
          playContext(data.folder.tracks.map(t => t.id), data.folder.tracks[0].id, data.folder.name);
        } else {
          toast(`Added "${data.folder.name}", but no supported audio files were found inside`);
        }
      } catch (e) {
        toast('Could not add folder', 'danger');
        $('fbSelectBtn').disabled = false;
        $('fbSelectBtn').textContent = 'Stream This Folder';
      }
    });
    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalCancelBtn').addEventListener('click', closeModal);

    await loadDir(initialDir);
  }

  // =========================================================================
  // Free Online Real Music Providers (Audius Full-Length + iTunes 30s)
  // =========================================================================
  const AUDIUS_PUBLIC_HOST = 'https://api.audius.co';
  const AUDIUS_APP_NAME = 'NoAppMusic';

  function normalizeOnlineTrack(raw) {
    if (!raw || !raw.id || !raw.streamUrl) return null;
    const provider = raw.provider === 'itunes' ? 'itunes' : 'audius';
    const fallbackCover = DATA.makeCover({
      c1: provider === 'audius' ? '#4c1d95' : '#0369a1',
      c2: '#0f172a',
      c3: provider === 'audius' ? '#a855f7' : '#38bdf8',
      accent: provider === 'audius' ? '#e9d5ff' : '#bae6fd',
      style: 'orbital',
      title: String(raw.title || 'Track').slice(0, 13),
      subtitle: provider === 'audius' ? 'Audius' : 'iTunes',
      seed: Math.abs(String(raw.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 900
    });
    const entry = {
      id: raw.id,
      providerId: raw.providerId || raw.id,
      provider,
      title: String(raw.title || 'Untitled'),
      artistId: 'local',
      artistName: String(raw.artistName || 'Artist'),
      albumId: 'local-al',
      albumName: String(raw.albumName || (provider === 'audius' ? 'Audius' : 'iTunes')),
      duration: Number(raw.duration) || (provider === 'itunes' ? 30 : 180),
      plays: Number(raw.plays) || 0,
      genre: String(raw.genre || 'Music'),
      explicit: false,
      color: provider === 'audius' ? '#9333ea' : '#0284c7',
      cover: raw.cover || fallbackCover,
      type: 'track',
      streamUrl: raw.streamUrl,
      fullLength: provider === 'audius',
      lyrics: [{
        time: 0,
        text: provider === 'audius'
          ? '♪ Streaming full-length real track free from Audius — open Visualizer for live spectrum! ♪'
          : '♪ Playing 30-second high-quality preview from iTunes ♪'
      }]
    };
    onlineTrackMap.set(entry.id, entry);
    return entry;
  }

  function mapDirectAudius(t) {
    if (!t || !t.id || !t.title) return null;
    const art = t.artwork || {};
    const user = t.user || {};
    return normalizeOnlineTrack({
      id: 'aud-' + t.id,
      providerId: String(t.id),
      provider: 'audius',
      title: t.title,
      artistName: user.name || user.handle || 'Audius Artist',
      albumName: t.mood || t.genre || 'Audius Single',
      duration: Number(t.duration) || 180,
      plays: Number(t.play_count) || 0,
      genre: t.genre || 'Music',
      cover: art['480x480'] || art['1000x1000'] || art['150x150'] || '',
      streamUrl: (runtime.serverMode || runtime.proxyMode)
        ? `/api/online/stream/audius/${encodeURIComponent(t.id)}`
        : `${AUDIUS_PUBLIC_HOST}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=${AUDIUS_APP_NAME}`
    });
  }

  function mapDirectItunes(item) {
    if (!item || !item.trackId || !item.previewUrl) return null;
    return normalizeOnlineTrack({
      id: 'itn-' + item.trackId,
      providerId: String(item.trackId),
      provider: 'itunes',
      title: item.trackName || 'Untitled',
      artistName: item.artistName || 'Artist',
      albumName: item.collectionName || 'Single',
      duration: 30,
      plays: 0,
      genre: item.primaryGenreName || 'Pop',
      cover: String(item.artworkUrl100 || '').replace('100x100bb', '480x480bb'),
      streamUrl: item.previewUrl
    });
  }

  async function fetchOnlineTrendingApi(genre = '', limit = 24) {
    if (runtime.serverMode || runtime.proxyMode) {
      const qs = `limit=${limit}${genre ? `&genre=${encodeURIComponent(genre)}` : ''}`;
      const res = await fetch(`/api/online/trending?${qs}`);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.tracks)) {
        return data.tracks.map(normalizeOnlineTrack).filter(Boolean);
      }
      throw new Error((data && data.error) || 'Trending failed');
    }
    const gqs = genre ? `&genre=${encodeURIComponent(genre)}` : '';
    const res = await fetch(`${AUDIUS_PUBLIC_HOST}/v1/tracks/trending?time=week&limit=${limit}${gqs}&app_name=${AUDIUS_APP_NAME}`);
    const data = await res.json();
    if (data && Array.isArray(data.data)) {
      return data.data.map(mapDirectAudius).filter(Boolean);
    }
    throw new Error('Audius unavailable');
  }

  async function fetchOnlineSearchApi(query, provider = 'audius', limit = 20) {
    if (runtime.serverMode || runtime.proxyMode) {
      const res = await fetch(`/api/online/search?q=${encodeURIComponent(query)}&provider=${encodeURIComponent(provider)}&limit=${limit}`);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.tracks)) {
        return data.tracks.map(normalizeOnlineTrack).filter(Boolean);
      }
      throw new Error((data && data.error) || 'Search failed');
    }
    if (provider === 'itunes') {
      const res = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=${limit}&term=${encodeURIComponent(query)}`);
      const data = await res.json();
      return (data && Array.isArray(data.results)) ? data.results.map(mapDirectItunes).filter(Boolean) : [];
    }
    const res = await fetch(`${AUDIUS_PUBLIC_HOST}/v1/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&app_name=${AUDIUS_APP_NAME}`);
    const data = await res.json();
    return (data && Array.isArray(data.data)) ? data.data.map(mapDirectAudius).filter(Boolean) : [];
  }

  async function loadOnlineTrending(force = false) {
    if (!runtime.isOnline) {
      runtime.onlineTrendingState = 'error';
      if (force) toast('You are offline — connect to internet for online discovery', 'danger');
      if (currentRoute().view === 'home') renderHomeView();
      return;
    }
    if (runtime.onlineTrendingState === 'loading') return;
    if (!force && onlineTrendingTracks.length) return;
    runtime.onlineTrendingState = 'loading';
    if (currentRoute().view === 'home' && runtime.homeFilter === 'online') renderHomeView();
    try {
      const tracks = await fetchOnlineTrendingApi('', 24);
      onlineTrendingTracks.length = 0;
      onlineTrendingTracks.push(...tracks);
      runtime.onlineTrendingState = 'ready';
      if (currentRoute().view === 'home') renderHomeView();
      if (force && tracks.length) toast(`Loaded ${tracks.length} online tracks from Audius`, 'success');
    } catch (e) {
      runtime.onlineTrendingState = 'error';
      if (currentRoute().view === 'home' && runtime.homeFilter === 'online') renderHomeView();
      if (force) toast('Could not load online music — check your internet connection', 'danger');
    }
  }

  async function loadOnlineGenre(audGenre, genreId) {
    if (onlineGenreCache.has(audGenre)) return;
    onlineGenreCache.set(audGenre, []); // sentinel to prevent duplicate fetches
    try {
      const tracks = await fetchOnlineTrendingApi(audGenre, 20);
      onlineGenreCache.set(audGenre, tracks);
      if (currentRoute().view === 'genre' && currentRoute().id === genreId) {
        renderGenreView(genreId);
      }
    } catch (e) {
      onlineGenreCache.delete(audGenre);
    }
  }

  function scheduleOnlineSearch() {
    if (runtime.onlineSearchTimer) clearTimeout(runtime.onlineSearchTimer);
    const q = runtime.searchQuery.trim();
    if (!q || !runtime.isOnline) {
      onlineSearchTracks.length = 0;
      runtime.onlineSearchState = !q ? 'idle' : 'error';
      if (currentRoute().view === 'search') renderSearchView();
      return;
    }
    runtime.onlineSearchState = 'loading';
    const provider = runtime.onlineProvider;
    runtime.onlineSearchTimer = setTimeout(async () => {
      try {
        const tracks = await fetchOnlineSearchApi(q, provider, 20);
        // Ignore stale responses if query or provider changed while fetching
        if (runtime.searchQuery.trim() !== q || runtime.onlineProvider !== provider) return;
        onlineSearchTracks.length = 0;
        onlineSearchTracks.push(...tracks);
        runtime.onlineSearchState = 'ready';
        if (currentRoute().view === 'search') renderSearchView();
      } catch (e) {
        if (runtime.searchQuery.trim() !== q || runtime.onlineProvider !== provider) return;
        onlineSearchTracks.length = 0;
        runtime.onlineSearchState = 'error';
        if (currentRoute().view === 'search') renderSearchView();
      }
    }, 360);
  }

  async function probeLocalServer() {
    const meta = document.querySelector('meta[name="noappmusic-server-mode"]') || document.querySelector('meta[name="spotify-server-mode"]');
    const declaredMode = meta ? (meta.getAttribute('content') || '').trim().toLowerCase() : '';

    if (declaredMode === 'local' || declaredMode === 'proxy') {
      try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        if (!res.ok) throw new Error('no api');
        const data = await res.json();
        if (data && data.ok && data.mode === 'local-server') {
          runtime.serverMode = true;
          runtime.proxyMode = false;
          runtime.serverInfo = data;
          const openBtn = $('openFolderTopBtn');
          if (openBtn) openBtn.title = 'Browse a folder on your computer (direct streaming, zero upload)';
          updateOfflineStatusUI();
          loadServerFolders(false);
          if (runtime.isOnline) loadOnlineTrending(false);
          return;
        }
        if (data && data.ok && data.mode === 'proxy-server') {
          runtime.serverMode = false;
          runtime.proxyMode = true;
          runtime.serverInfo = data;
          updateOfflineStatusUI();
          restoreSavedFolders();
          if (runtime.isOnline) loadOnlineTrending(false);
          return;
        }
      } catch (e) {
        // Fall through to standalone browser mode
      }
    }

    // Standalone static hosting (GitHub Pages, Vercel, Netlify, file://) — no /api calls
    runtime.serverMode = false;
    runtime.proxyMode = false;
    updateOfflineStatusUI();
    restoreSavedFolders();
    if (runtime.isOnline) loadOnlineTrending(false);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || (location.protocol !== 'http:' && location.protocol !== 'https:')) {
      runtime.swState = 'unsupported';
      updateOfflineStatusUI();
      return;
    }
    navigator.serviceWorker.register('/sw.js')
      .then(reg => {
        runtime.swRegistration = reg;
        runtime.swState = 'ready';
        updateOfflineStatusUI();
        if (currentRoute().view === 'settings' || currentRoute().view === 'home') renderMainView();
      })
      .catch(() => {
        runtime.swState = 'error';
        updateOfflineStatusUI();
      });

    navigator.serviceWorker.addEventListener('message', event => {
      if (event.data && event.data.type === 'CACHE_REFRESHED') {
        runtime.swState = 'ready';
        updateOfflineStatusUI();
        toast('Offline cache updated — ready without internet!', 'success');
        if (currentRoute().view === 'settings') renderSettingsView();
      }
    });
  }

  function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && window.innerWidth <= 900);
  }

  let _webMessageBridgeAdapter = null;
  let _webMessageBridgeHasAudioPerm = false;
  let _webMessageBridgeInitialized = false;

  function _initWebMessageBridgeListener() {
    if (_webMessageBridgeInitialized) return;
    const raw = window.NoAppMusicBridge;
    if (!raw || typeof raw.postMessage !== 'function') return;
    _webMessageBridgeInitialized = true;
    try {
      raw.onmessage = function (event) {
        try {
          const msg = JSON.parse(String(event && event.data || '{}'));
          if (msg.action === 'ready' && typeof msg.hasAudioPermission === 'boolean') {
            _webMessageBridgeHasAudioPerm = msg.hasAudioPermission;
            if (msg.hasAudioPermission) {
              raw.postMessage(JSON.stringify({ action: 'scanMediaStore' }));
            }
          } else if (msg.action === 'permissionStatus' && typeof msg.granted === 'boolean') {
            _webMessageBridgeHasAudioPerm = msg.granted;
          }
        } catch (e) {}
      };
      raw.postMessage(JSON.stringify({ action: 'ping' }));
    } catch (e) {}
  }

  function getNativeBridge() {
    try {
      // 1. Prefer origin-restricted WebViewCompat.addWebMessageListener bridge
      if (window.NoAppMusicBridge && typeof window.NoAppMusicBridge.postMessage === 'function') {
        _initWebMessageBridgeListener();
        if (!_webMessageBridgeAdapter) {
          const send = (payload) => {
            try {
              window.NoAppMusicBridge.postMessage(JSON.stringify(payload));
            } catch (e) {}
          };
          _webMessageBridgeAdapter = {
            isNativeApp: () => true,
            hasAudioPermission: () => _webMessageBridgeHasAudioPerm,
            requestAudioPermission: () => send({ action: 'requestAudioPermission' }),
            scanMediaStore: () => send({ action: 'scanMediaStore' }),
            updateNowPlaying: (title, artist, album, coverUrl, isPlaying, positionSec, durationSec) =>
              send({ action: 'updateNowPlaying', title, artist, album, coverUrl, isPlaying, positionSec, durationSec }),
            updatePlaybackPosition: (isPlaying, positionSec, durationSec) =>
              send({ action: 'updatePlaybackPosition', isPlaying, positionSec, durationSec })
          };
        }
        return _webMessageBridgeAdapter;
      }
      // 2. Fallback for older Android System WebView APKs
      const b = window.NoAppMusicNative;
      if (b && typeof b.isNativeApp === 'function' && b.isNativeApp()) return b;
    } catch (e) {}
    return null;
  }

  function syncNativeMediaStoreTracks(items) {
    if (!Array.isArray(items)) return { added: 0, removed: 0, total: 0 };
    const seenTrackIds = new Set();
    const seenFolderIds = new Set();
    let added = 0;
    let removed = 0;
    const now = Date.now();

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !item.id || !item.audioUrl) continue;
      const folderPath = String(item.folderPath || 'Device Music').trim() || 'Device Music';
      const folderName = String(item.folderName || folderPath.split('/').pop() || 'Device Music').trim() || 'Device Music';
      const rootId = 'mediastore';
      const folderId = 'msfld_' + (SCANNER ? SCANNER.fnv1aHash(folderPath.toLowerCase()) : folderPath.replace(/[^a-z0-9]/gi, '_').toLowerCase());
      seenFolderIds.add(folderId);

      let folder = getFolder(folderId);
      if (!folder) {
        folder = {
          id: folderId,
          rootId,
          name: folderName,
          dirPath: folderPath,
          handle: null,
          trackIds: [],
          subfolders: [],
          source: 'mediastore',
          needsPermission: false,
          cover: makeFolderCover(folderPath),
          lastScanned: now
        };
        localFolders.push(folder);
        if (libraryIndex) libraryIndex.registerFolder(folder);
      } else {
        folder.name = folderName;
        folder.needsPermission = false;
        folder.lastScanned = now;
      }

      const trackId = 'ms_' + String(item.id);
      seenTrackIds.add(trackId);
      const existing = libraryIndex ? libraryIndex.getTrackById(trackId) : localTracks.find(t => t.id === trackId);
      const cover = item.coverUrl || folder.cover || DEFAULT_LOCAL_COVER;
      const duration = Number(item.duration) || 0;
      const fileSize = Number(item.fileSize) || 0;
      const lastModified = Number(item.lastModified) || 0;
      const fingerprint = SCANNER ? SCANNER.makeFileFingerprint(fileSize, lastModified) : `${fileSize}:${lastModified}`;

      if (existing) {
        existing.title = item.title || existing.title;
        existing.artistName = item.artistName || existing.artistName;
        existing.albumName = item.albumName || existing.albumName;
        existing.duration = duration || existing.duration;
        existing.localUrl = item.audioUrl;
        existing.cover = cover;
        existing.fileSize = fileSize;
        existing.lastModified = lastModified;
        existing.fingerprint = fingerprint;
        existing._metaParsed = true;
      } else {
        const entry = {
          id: trackId,
          title: item.title || item.fileName || 'Track',
          artistId: 'local',
          artistName: item.artistName || 'Unknown Artist',
          albumId: 'local-al',
          albumName: item.albumName || folderName,
          rootId,
          folderId: folder.id,
          folderName: folder.name,
          subfolder: 'Root',
          relativePath: item.relativePath || `${folderPath}/${item.fileName || item.title}`,
          fileName: item.fileName || `${item.title || 'track'}.mp3`,
          fileSize,
          lastModified,
          fingerprint,
          fileKey: `${trackId}|${fingerprint}`,
          duration,
          plays: 0,
          genre: 'Local',
          explicit: false,
          color: '#10b981',
          cover,
          type: 'track',
          source: 'mediastore',
          localUrl: item.audioUrl,
          fileRef: null,
          fileHandle: null,
          _metaParsed: true,
          _metaScheduled: true,
          lyrics: [{ time: 0, text: `♪ Playing from ${folder.name} — open Visualizer for live spectrum! ♪` }]
        };
        localTracks.push(entry);
        folder.trackIds.push(entry.id);
        if (libraryIndex) libraryIndex.registerTrack(entry);
        added++;
      }
    }

    // Remove stale MediaStore tracks that were deleted from device storage
    for (let i = localTracks.length - 1; i >= 0; i--) {
      const t = localTracks[i];
      if (t && t.source === 'mediastore' && !seenTrackIds.has(t.id)) {
        const fld = getFolder(t.folderId);
        if (fld) fld.trackIds = fld.trackIds.filter(id => id !== t.id);
        if (libraryIndex) libraryIndex.unregisterTrack(t);
        localTracks.splice(i, 1);
        removed++;
      }
    }

    // Remove empty MediaStore folders
    for (let i = localFolders.length - 1; i >= 0; i--) {
      const f = localFolders[i];
      if (f && f.source === 'mediastore' && !seenFolderIds.has(f.id) && f.trackIds.length === 0) {
        if (libraryIndex) libraryIndex.unregisterFolder(f.id);
        localFolders.splice(i, 1);
      }
    }

    renderLibrary();
    if (['local', 'home', 'settings'].includes(currentRoute().view)) renderMainView();

    const total = localTracks.filter(t => t.source === 'mediastore').length;
    if (added > 0 && !runtime._nativeInitialToastShown) {
      runtime._nativeInitialToastShown = true;
      toast(`Loaded ${total} song${total === 1 ? '' : 's'} from your phone instantly`, 'success');
    } else if (added > 0 || removed > 0) {
      toast(`Phone music updated: ${added} added, ${removed} removed`, added > 0 ? 'success' : '');
    }
    return { added, removed, total };
  }

  window.__noAppMusicOnMediaAction = function (action, seekSec) {
    try {
      if (action === 'play') {
        if (!audio.isPlaying) {
          if (runtime.currentTrackId) audio.play();
          else if (typeof togglePlay === 'function') togglePlay();
        }
      } else if (action === 'pause') {
        if (audio.isPlaying) audio.pause();
      } else if (action === 'next') {
        if (typeof nextTrack === 'function') nextTrack();
      } else if (action === 'prev') {
        if (typeof prevTrack === 'function') prevTrack();
      } else if (action === 'seek' && typeof seekSec === 'number' && seekSec >= 0) {
        if (typeof audio.seek === 'function') audio.seek(seekSec);
      }
      const curTrack = runtime.currentTrackId ? getTrack(runtime.currentTrackId) : null;
      if (curTrack) syncMediaSession(curTrack);
    } catch (e) {}
  };

  window.__noAppMusicOnMediaStoreTracks = function (items) {
    try {
      syncNativeMediaStoreTracks(items);
    } catch (e) {
      console.error('MediaStore sync failed:', e);
    }
  };

  window.__noAppMusicOnPermissionResult = function (granted) {
    _webMessageBridgeHasAudioPerm = Boolean(granted);
    if (!granted) {
      toast('Audio permission denied. Allow access to scan phone music automatically.', 'danger');
    }
  };

  function openMobileAutoScanModal() {
    const nativeBridge = getNativeBridge();
    const canDirPicker = typeof window.showDirectoryPicker === 'function';
    const autoRescan = state.autoScanMobileFolders !== false;
    const savedCount = localFolders.length;
    const songCount = localTracks.length;
    const mobile = isMobileDevice();

    openModal(`
      <div class="modal-head" style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px">
        <h2 style="margin:0;font-size:19px;font-weight:800;color:var(--text-primary)">${mobile ? 'Auto-Scan Phone Music' : 'Auto-Scan Device Music'}</h2>
        <button type="button" class="icon-btn" id="modalCloseOnlyBtn" aria-label="Close modal">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:14px">
        <p style="font-size:13px;line-height:1.5;color:var(--text-secondary);margin:0">
          ${nativeBridge
            ? 'Read all songs directly from Android\'s <strong>MediaStore</strong> database — instant indexing with titles, artists, albums, durations &amp; cover art.'
            : `Find all songs on your ${mobile ? 'phone' : 'device'} in one tap. For privacy, browsers ask for a one-time folder or file permission — selecting <strong>Music</strong> or <strong>Downloads</strong> scans every nested subfolder automatically and skips duplicates.`}
        </p>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${nativeBridge ? `
          <button type="button" class="btn-primary" id="autoScanNativeBtn" style="width:100%;justify-content:center;padding:12px 16px">
            Scan Phone Music Instantly (MediaStore)
          </button>` : ''}
          <button type="button" class="${nativeBridge ? 'btn-secondary' : 'btn-primary'}" id="autoScanFolderActionBtn" style="width:100%;justify-content:center;padding:12px 16px">
            ${canDirPicker ? 'Scan Folder &amp; Remember (Auto-Rescan)' : 'Scan Music Folder (All Subfolders)'}
          </button>
          <button type="button" class="btn-secondary" id="autoScanFilesActionBtn" style="width:100%;justify-content:center;padding:12px 16px">
            Find All Audio Files (Multi-Select)
          </button>
        </div>
        <label style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:10px;border:1px solid var(--rule);cursor:pointer;font-size:13px;color:var(--text-primary)">
          <span>Auto-rescan saved folders on app launch</span>
          <input type="checkbox" id="autoRescanToggleInput" ${autoRescan ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)">
        </label>
        <div style="font-size:12px;color:var(--text-secondary);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span>Indexed: <strong>${songCount}</strong> song${songCount === 1 ? '' : 's'} across <strong>${savedCount}</strong> folder${savedCount === 1 ? '' : 's'}</span>
          <span>Never uploaded</span>
        </div>
      </div>
    `);

    const nativeBtn = $('autoScanNativeBtn');
    if (nativeBtn && nativeBridge) {
      nativeBtn.addEventListener('click', () => {
        closeModal();
        nativeBridge.scanMediaStore();
      });
    }

    const toggle = $('autoRescanToggleInput');
    if (toggle) {
      toggle.addEventListener('change', () => {
        state.autoScanMobileFolders = !!toggle.checked;
        saveState();
        toast(toggle.checked ? 'Auto-rescan on launch enabled' : 'Auto-rescan on launch paused');
      });
    }
    const folderBtn = $('autoScanFolderActionBtn');
    if (folderBtn) {
      folderBtn.addEventListener('click', () => {
        closeModal();
        openLocalFolder();
      });
    }
    const filesBtn = $('autoScanFilesActionBtn');
    if (filesBtn) {
      filesBtn.addEventListener('click', () => {
        closeModal();
        $('localFileInput').click();
      });
    }
    const closeBtn = $('modalCloseOnlyBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
  }

  async function restoreCachedMusicIndex() {
    if (!SCANNER || !SCANNER.MusicIndexDB) return 0;
    const [cachedFolders, cachedTracks] = await Promise.all([
      SCANNER.MusicIndexDB.getAll('folders'),
      SCANNER.MusicIndexDB.getAll('tracks')
    ]);
    if (!cachedFolders.length && !cachedTracks.length) return 0;

    let restoredTracks = 0;
    let sliceStart = performance.now();
    for (let i = 0; i < cachedFolders.length; i++) {
      const cf = cachedFolders[i];
      if (!cf || !cf.id) continue;
      if (libraryIndex && libraryIndex.getFolderById(cf.id)) continue;
      const folder = {
        id: cf.id,
        rootId: cf.rootId || cf.id,
        name: cf.name || 'Saved Folder',
        dirPath: cf.dirPath || cf.name || 'Saved Folder',
        handle: null,
        trackIds: [],
        subfolders: [],
        source: cf.source || 'handle',
        needsPermission: true,
        cover: makeFolderCover(cf.dirPath || cf.name || 'Saved Folder'),
        lastScanned: cf.lastScanned || 0
      };
      localFolders.push(folder);
      if (libraryIndex) libraryIndex.registerFolder(folder);
    }

    for (let i = 0; i < cachedTracks.length; i++) {
      const ct = cachedTracks[i];
      if (!ct || !ct.id) continue;
      if (libraryIndex && libraryIndex.getTrackById(ct.id)) continue;
      const folder = getFolder(ct.folderId);
      const entry = {
        id: ct.id,
        title: ct.title || ct.fileName || 'Track',
        artistId: 'local',
        artistName: ct.artistName || 'Local Artist',
        albumId: 'local-al',
        albumName: ct.albumName || ct.folderName || 'Local Files',
        rootId: ct.rootId || '',
        folderId: ct.folderId || null,
        folderName: ct.folderName || (folder ? folder.name : 'Local Files'),
        subfolder: 'Root',
        relativePath: ct.relativePath || ct.fileName || '',
        fileName: ct.fileName || '',
        fileSize: ct.fileSize || 0,
        lastModified: ct.lastModified || 0,
        fingerprint: ct.fingerprint || '',
        fileKey: `${(ct.fileName || '').replace(/\\/g, '/')}|${ct.fingerprint || '0:0'}`,
        duration: ct.duration || 0,
        plays: 0,
        genre: ct.genre || 'Local',
        explicit: false,
        color: '#10b981',
        cover: (folder && folder.cover) ? folder.cover : DEFAULT_LOCAL_COVER,
        type: 'track',
        localUrl: '',
        fileRef: null,
        fileHandle: ct.fileHandle || null,
        _metaParsed: Boolean(ct.title && ct.duration > 0),
        _metaScheduled: false,
        lyrics: [{ time: 0, text: `♪ Playing from ${ct.folderName || 'Local Files'} — open Visualizer for live spectrum! ♪` }]
      };
      localTracks.push(entry);
      if (folder) folder.trackIds.push(entry.id);
      if (libraryIndex) libraryIndex.registerTrack(entry);
      restoredTracks++;

      if (performance.now() - sliceStart >= (scannerConfig.sliceBudgetMs || 6)) {
        await SCANNER.adaptiveYield();
        sliceStart = performance.now();
      }
    }
    return restoredTracks;
  }

  async function restoreSavedFolders() {
    // 0. If running inside the Android APK, query MediaStore directly (instant OS SQLite index)
    const nativeBridge = getNativeBridge();
    if (nativeBridge) {
      try {
        if (nativeBridge.hasAudioPermission()) {
          nativeBridge.scanMediaStore();
        }
      } catch (e) {}
    }

    // 1. Display cached library index immediately before touching filesystem permissions
    if (SCANNER) SCANNER.perfMark('restore-cache-start');
    const cachedCount = await restoreCachedMusicIndex();
    if (cachedCount > 0) {
      if (SCANNER) {
        SCANNER.perfMark('restore-cache-end');
        SCANNER.perfMeasure('restore-cache', 'restore-cache-start', 'restore-cache-end');
      }
      renderLibrary();
      if (['local', 'home', 'settings'].includes(currentRoute().view)) renderMainView();
    }

    // 2. Restore saved directory handles & reconcile in background if permission is already granted
    const saved = await FolderHandleStore.getAll();
    if (!saved.length) return;
    let totalAutoFound = 0;
    const autoScanEnabled = state.autoScanMobileFolders !== false;
    for (const rec of saved) {
      if (!rec || !rec.handle) continue;
      let folder = getFolder(rec.id);
      if (!folder) {
        folder = {
          id: rec.id,
          rootId: rec.id,
          name: rec.name || rec.handle.name || 'Saved Folder',
          dirPath: rec.name || rec.handle.name || 'Saved Folder',
          handle: rec.handle,
          trackIds: [],
          subfolders: [],
          source: 'handle',
          needsPermission: true,
          cover: makeFolderCover(rec.name || rec.handle.name || 'Saved Folder'),
          lastScanned: 0
        };
        localFolders.push(folder);
        if (libraryIndex) libraryIndex.registerFolder(folder);
      } else {
        folder.handle = rec.handle;
      }
      if (!autoScanEnabled) continue;
      try {
        if (typeof rec.handle.queryPermission === 'function') {
          const perm = await rec.handle.queryPermission({ mode: 'read' });
          if (perm === 'granted') {
            const stats = await scanFolderHandle(folder, { silent: true, isRescan: true });
            if (stats && stats.added > 0) totalAutoFound += stats.added;
          }
        }
      } catch (e) {
        folder.needsPermission = true;
      }
    }
    if (totalAutoFound > 0) {
      toast(`Auto-scanned ${totalAutoFound} new song${totalAutoFound === 1 ? '' : 's'} from saved folders`, 'success');
    }
    renderLibrary();
    if (['local', 'home', 'settings'].includes(currentRoute().view)) renderMainView();
  }

  // Deduplicated cloud upload helper (SHA-256 checked before uploading bytes to R2)
  async function saveLocalTrackToR2(track) {
    if (!track || !track.fileRef) {
      toast('Select a local audio file first to save to Cloud', 'danger');
      return;
    }
    try {
      toast(`Checking cloud for "${track.title}"…`);
      const buf = await track.fileRef.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const sha256 = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
      const checkRes = await fetch('/api/cloud/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sha256,
          title: track.title,
          artistName: trackArtistName(track),
          albumName: trackAlbumName(track)
        })
      });
      const checkData = await checkRes.json().catch(() => ({}));
      if (!checkRes.ok) {
        toast(checkData.error || 'Please log in first to save songs to Cloud', 'danger');
        return;
      }
      if (checkData.exists) {
        toast(`"${track.title}" is already saved — linked to your library!`, 'success');
        return;
      }
      const fd = new FormData();
      fd.append('file', track.fileRef);
      fd.append('title', track.title);
      fd.append('artistName', trackArtistName(track));
      fd.append('albumName', trackAlbumName(track));
      fd.append('duration', String(Math.round(track.duration || 180)));
      const upRes = await fetch('/api/cloud/upload', { method: 'POST', body: fd });
      const upData = await upRes.json().catch(() => ({}));
      if (!upRes.ok || !upData.ok) {
        toast(upData.error || 'Could not upload song', 'danger');
        return;
      }
      toast(
        upData.deduplicated
          ? `"${track.title}" linked to your library!`
          : `Saved "${track.title}" to your cloud library!`,
        'success'
      );
    } catch (e) {
      toast('Cloud upload failed — please log in and try again', 'danger');
    }
  }

  // Export helpers (JSON & M3U playlist files)
  function downloadTextFile(filename, text, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  function downloadJson(filename, data) {
    downloadTextFile(filename, JSON.stringify(data, null, 2), 'application/json');
  }
  function safeSlug(name) {
    return String(name || 'playlist').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'playlist';
  }
  function exportPlaylistJson(pl) {
    const tracks = pl.trackIds.map(getTrack).filter(Boolean).map(t => t.provider ? t : serializeTrackMeta(t));
    const payload = {
      name: pl.name,
      description: pl.description || '',
      color: pl.color || '#1ed760',
      exportedAt: new Date().toISOString(),
      trackIds: pl.trackIds.slice(),
      tracks
    };
    downloadJson(`${safeSlug(pl.name)}.json`, payload);
  }
  function exportPlaylistM3u(pl) {
    const lines = ['#EXTM3U', `#PLAYLIST:${pl.name}`];
    pl.trackIds.map(getTrack).filter(Boolean).forEach(t => {
      const dur = Math.round(t.duration || -1);
      lines.push(`#EXTINF:${dur},${trackArtistName(t)} - ${t.title}`);
      if (t.isStreamed && t.localUrl) lines.push(t.localUrl);
      else if (t.provider && t.streamUrl) lines.push(t.streamUrl);
      else if (t.relativePath) lines.push(t.relativePath);
      else lines.push(`${trackArtistName(t)} - ${t.title}`);
    });
    downloadTextFile(`${safeSlug(pl.name)}.m3u`, lines.join('\n') + '\n', 'audio/x-mpegurl;charset=utf-8');
  }

  // =========================================================================
  // Slider Drag Binding (Seek & Volume)
  // =========================================================================
  function bindSlider(el, onRatio, onHover) {
    let dragging = false;
    const calc = e => {
      const rect = el.getBoundingClientRect();
      return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    };
    el.addEventListener('mousedown', e => {
      dragging = true;
      el.classList.add('dragging');
      onRatio(calc(e));
    });
    window.addEventListener('mousemove', e => {
      if (dragging) onRatio(calc(e));
    });
    window.addEventListener('mouseup', () => {
      if (dragging) {
        dragging = false;
        el.classList.remove('dragging');
      }
    });
    if (onHover) {
      el.addEventListener('mousemove', e => onHover(calc(e), true));
      el.addEventListener('mouseleave', () => onHover(0, false));
    }
  }

  bindSlider($('seekBarWrap'), r => {
    const dur = audio.getDuration();
    audio.seek(r * dur);
    updateProgressUI(r * dur, dur);
  }, (r, show) => {
    const tip = $('seekTooltip');
    tip.classList.toggle('hidden', !show);
    if (show) {
      tip.style.left = (r * 100) + '%';
      tip.textContent = formatTime(r * audio.getDuration());
    }
  });

  bindSlider($('fsSeekWrap'), r => {
    const dur = audio.getDuration();
    audio.seek(r * dur);
    updateProgressUI(r * dur, dur);
  });

  bindSlider($('volumeBarWrap'), r => {
    state.volume = r;
    state.muted = r === 0;
    audio.setVolume(r);
    audio.setMuted(state.muted);
    saveState();
    updatePlayerUI();
  });

  // =========================================================================
  // Resizable Sidebar & Right Panel Handles
  // =========================================================================
  function setupResize(handle, targetEl, side) {
    let active = false;
    handle.addEventListener('mousedown', e => {
      active = true;
      handle.classList.add('dragging');
      e.preventDefault();
    });
    window.addEventListener('mousemove', e => {
      if (!active) return;
      if (side === 'left') {
        const w = Math.max(220, Math.min(420, e.clientX - 10));
        targetEl.style.width = w + 'px';
      } else {
        const w = Math.max(260, Math.min(460, window.innerWidth - e.clientX - 10));
        targetEl.style.width = w + 'px';
      }
    });
    window.addEventListener('mouseup', () => {
      if (active) {
        active = false;
        handle.classList.remove('dragging');
      }
    });
  }
  setupResize($('leftResizeHandle'), sidebar, 'left');
  setupResize(rightResizeHandle, rightPanel, 'right');

  // =========================================================================
  // Event Wiring
  // =========================================================================
  $('brandBtn').addEventListener('click', () => navigate({ view: 'home' }));
  $('homeNavBtn').addEventListener('click', () => navigate({ view: 'home' }));
  $('navBackBtn').addEventListener('click', () => {
    if (runtime.historyPos > 0) {
      runtime.historyPos--;
      navigate(currentRoute(), false);
    }
  });
  $('navForwardBtn').addEventListener('click', () => {
    if (runtime.historyPos < runtime.historyStack.length - 1) {
      runtime.historyPos++;
      navigate(currentRoute(), false);
    }
  });

  // Global Search
  globalSearchInput.addEventListener('focus', () => {
    if (currentRoute().view !== 'search') navigate({ view: 'search' });
  });
  globalSearchInput.addEventListener('input', () => {
    runtime.searchQuery = globalSearchInput.value;
    searchClearBtn.classList.toggle('hidden', !runtime.searchQuery);
    if (currentRoute().view !== 'search') navigate({ view: 'search' });
    else renderSearchView();
    scheduleOnlineSearch();
  });
  globalSearchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && runtime.searchQuery.trim()) {
      const term = runtime.searchQuery.trim();
      state.recentSearches = [term, ...state.recentSearches.filter(x => x.toLowerCase() !== term.toLowerCase())].slice(0, 6);
      saveState();
    }
  });
  searchClearBtn.addEventListener('click', () => {
    globalSearchInput.value = '';
    runtime.searchQuery = '';
    onlineSearchTracks.length = 0;
    runtime.onlineSearchState = 'idle';
    searchClearBtn.classList.add('hidden');
    renderSearchView();
    globalSearchInput.focus();
  });
  $('browseCategoriesBtn').addEventListener('click', () => {
    globalSearchInput.value = '';
    runtime.searchQuery = '';
    navigate({ view: 'search' });
  });

  // Top bar actions
  $('openFolderTopBtn').addEventListener('click', openLocalFolder);
  if ($('sidebarOpenFolderBtn')) $('sidebarOpenFolderBtn').addEventListener('click', openLocalFolder);
  if ($('offlineStatusPill')) {
    $('offlineStatusPill').addEventListener('click', () => navigate({ view: 'local' }));
  }
  $('localFolderInput').addEventListener('change', e => {
    importFolderFromFileList(e.target.files);
    e.target.value = '';
  });
  $('uploadLocalTopBtn').addEventListener('click', () => $('localFileInput').click());
  $('localFileInput').addEventListener('change', e => {
    importLocalFiles(e.target.files);
    e.target.value = '';
  });
  $('playlistAudioFileInput').addEventListener('change', e => {
    const addedIds = upsertLooseLocalFiles(e.target.files);
    e.target.value = '';
    if (!addedIds.length) {
      runtime.pendingPlaylistFileCallback = null;
      toast('No supported audio files found', 'danger');
      return;
    }
    const cb = runtime.pendingPlaylistFileCallback;
    runtime.pendingPlaylistFileCallback = null;
    if (typeof cb === 'function') {
      cb(addedIds);
      toast(`Selected ${addedIds.length} audio file${addedIds.length === 1 ? '' : 's'}`, 'success');
    }
  });
  // Topbar theme toggle is handled by React ThemeToggle (View Transitions ink bleed)
  $('shortcutsTopBtn').addEventListener('click', openShortcutsModal);

  $('notifBtn').addEventListener('click', e => {
    e.stopPropagation();
    state.notifications.forEach(n => n.unread = false);
    saveState();
    updateNotifUI();
    showPopoverAt($('notifBtn'), `
      <div class="menu-label">What's New</div>
      ${state.notifications.map(n => `
        <div class="notif-item" data-notif-track="${esc(n.trackId || '')}" data-notif-pl="${esc(n.playlistId || '')}">
          <h5>${esc(n.title)}</h5>
          <p>${esc(n.body)}</p>
          <small>${esc(n.time)}</small>
        </div>
      `).join('')}
    `);
    popoverEl.querySelectorAll('.notif-item').forEach(item => {
      item.addEventListener('click', () => {
        if (item.dataset.notifTrack) loadTrackById(item.dataset.notifTrack, { autoplay: true });
        else if (item.dataset.notifPl) navigate({ view: 'playlist', id: item.dataset.notifPl });
        hideOverlays();
      });
    });
  });

  // Sidebar controls
  $('collapseSidebarBtn').addEventListener('click', () => {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    saveState();
    renderLibrary();
  });
  $('createPlaylistBtn').addEventListener('click', () => openPlaylistModal(null));
  $('importPlaylistBtn').addEventListener('click', () => $('importPlaylistInput').click());
  $('importPlaylistInput').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data && data.name && Array.isArray(data.trackIds)) {
          if (Array.isArray(data.tracks)) {
            data.tracks.forEach(tr => {
              if (!tr || !tr.id) return;
              if (tr.provider) rememberOnlineTrack(tr);
              else if (tr.isSavedLocal || tr.folderId || tr.genre === 'Local') {
                savedLocalTrackMap.set(tr.id, tr);
              }
            });
          }
          const pl = {
            id: uid('pl'),
            name: String(data.name),
            description: String(data.description || 'Imported playlist'),
            creator: 'You',
            pinned: false,
            color: data.color || '#1ed760',
            cover: DATA.makeCover({ c1: '#0c4a6e', c2: '#0f172a', c3: '#0ea5e9', accent: '#bae6fd', style: 'waves', title: String(data.name).slice(0, 14), subtitle: 'Imported', seed: Math.floor(Math.random() * 900) }),
            trackIds: data.trackIds.filter(id => !!getTrack(id))
          };
          state.playlists.unshift(pl);
          saveState();
          renderLibrary();
          navigate({ view: 'playlist', id: pl.id });
          toast(`Imported "${pl.name}" (${pl.trackIds.length} songs)`, 'success');
        } else {
          toast('Invalid playlist JSON format', 'danger');
        }
      } catch (err) {
        toast('Could not parse JSON file', 'danger');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  $('libraryFilterPills').addEventListener('click', e => {
    const pill = e.target.closest('[data-lib-filter]');
    if (!pill) return;
    state.libraryFilter = pill.dataset.libFilter;
    saveState();
    renderLibrary();
  });
  $('librarySearchInput').addEventListener('input', renderLibrary);
  $('librarySortSelect').addEventListener('change', e => {
    state.librarySort = e.target.value;
    saveState();
    renderLibrary();
  });
  $('libraryViewToggleBtn').addEventListener('click', () => {
    state.libraryViewMode = state.libraryViewMode === 'list' ? 'grid' : 'list';
    saveState();
    renderLibrary();
  });

  // Mobile Sidebar Drawer helpers
  function openMobileSidebar() {
    sidebar.classList.add('mobile-open');
    const bd = $('sidebarBackdrop');
    if (bd) {
      bd.classList.remove('hidden');
      bd.setAttribute('aria-hidden', 'false');
    }
  }
  function closeMobileSidebar() {
    sidebar.classList.remove('mobile-open');
    const bd = $('sidebarBackdrop');
    if (bd) {
      bd.classList.add('hidden');
      bd.setAttribute('aria-hidden', 'true');
    }
  }
  const mobSbBtn = $('mobileSidebarToggleBtn');
  if (mobSbBtn) {
    mobSbBtn.addEventListener('click', () => {
      if (sidebar.classList.contains('mobile-open')) closeMobileSidebar();
      else openMobileSidebar();
    });
  }
  const closeMobSbBtn = $('closeMobileSidebarBtn');
  if (closeMobSbBtn) closeMobSbBtn.addEventListener('click', closeMobileSidebar);
  const sbBackdrop = $('sidebarBackdrop');
  if (sbBackdrop) sbBackdrop.addEventListener('click', closeMobileSidebar);

  libraryList.addEventListener('click', e => {
    const item = e.target.closest('.library-item');
    if (!item) return;
    const type = item.dataset.libType;
    const id = item.dataset.libId;
    if (type === 'liked') navigate({ view: 'liked' });
    else if (type === 'local') navigate({ view: 'local' });
    else if (type === 'folder') navigate({ view: 'local', folderId: id });
    else navigate({ view: type, id });
    closeMobileSidebar();
  });

  // Player Bar Controls
  $('playPauseBtn').addEventListener('click', togglePlayPause);
  $('prevBtn').addEventListener('click', prevTrack);
  $('nextBtn').addEventListener('click', () => nextTrack(false));
  $('shuffleBtn').addEventListener('click', toggleShuffle);
  $('repeatBtn').addEventListener('click', cycleRepeat);
  $('playerLikeBtn').addEventListener('click', () => toggleLike(runtime.currentTrackId));
  $('playerAddPlBtn').addEventListener('click', () => openAddToPlaylistModal(runtime.currentTrackId));
  $('playerArtBtn').addEventListener('click', () => openRightPanel('now'));
  $('playerTitle').addEventListener('click', () => {
    const t = getTrack(runtime.currentTrackId);
    if (t && t.albumId !== 'local-al') navigate({ view: 'album', id: t.albumId });
  });
  $('playerArtist').addEventListener('click', () => {
    const t = getTrack(runtime.currentTrackId);
    if (t && t.artistId !== 'local') navigate({ view: 'artist', id: t.artistId });
  });
  $('lyricsPanelBtn').addEventListener('click', () => openRightPanel('lyrics'));
  $('queuePanelBtn').addEventListener('click', () => openRightPanel('queue'));
  $('vizPanelBtn').addEventListener('click', () => openRightPanel('viz'));
  $('closeRightPanelBtn').addEventListener('click', closeRightPanel);
  $('eqBtn').addEventListener('click', openEqModal);
  $('fullscreenBtn').addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('noappmusic:open-mini-tab'));
  });

  $('muteBtn').addEventListener('click', () => {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    saveState();
    updatePlayerUI();
  });

  function setBoost(factor) {
    const clamped = Math.max(1, Math.min(3, Number(factor) || 1));
    state.volumeBoost = Math.round(clamped * 100) / 100;
    try {
      sessionStorage.setItem(BOOST_SESSION_KEY, String(state.volumeBoost));
    } catch (e) {}
    if (typeof audio.setVolumeBoost === 'function') {
      audio.setVolumeBoost(state.volumeBoost);
    }
    updatePlayerUI();
  }

  const boostBtnEl = $('boostBtn');
  if (boostBtnEl) {
    boostBtnEl.addEventListener('click', e => {
      e.stopPropagation();
      const presets = [1, 1.5, 2, 2.5, 3];
      const pct = Math.round((state.volumeBoost || 1) * 100);
      showPopoverAt(boostBtnEl, `
        <div class="menu-label" style="display:flex;justify-content:space-between;align-items:center">
          <span>Volume Amplifier</span>
          <span id="popBoostVal" style="color:var(--accent)">${pct}%</span>
        </div>
        <div style="padding:8px 12px 10px">
          <input type="range" id="popBoostRange" min="100" max="300" step="5" value="${pct}" style="width:100%;accent-color:var(--accent);cursor:pointer" aria-label="Volume amplifier">
          <div style="display:flex;justify-content:space-between;gap:4px;margin-top:8px">
            ${presets.map(p => `<button type="button" class="folder-mini-btn ${Math.abs((state.volumeBoost || 1) - p) < 0.01 ? 'play' : ''}" data-boost-preset="${p}" style="flex:1;padding:4px 0;text-align:center">${Math.round(p * 100)}%</button>`).join('')}
          </div>
          <p style="font-size:10.5px;color:var(--text-muted);margin-top:8px;line-height:1.35">Soft limiter active to reduce distortion above 100%.</p>
        </div>
      `);
      const rangeEl = $('popBoostRange');
      const valEl = $('popBoostVal');
      const syncPresetHighlight = cur => {
        popoverEl.querySelectorAll('[data-boost-preset]').forEach(btn => {
          btn.classList.toggle('play', Math.abs(Number(btn.dataset.boostPreset) - cur) < 0.01);
        });
      };
      if (rangeEl) {
        rangeEl.addEventListener('input', () => {
          const p = Number(rangeEl.value);
          if (valEl) valEl.textContent = p + '%';
          setBoost(p / 100);
          syncPresetHighlight(p / 100);
        });
      }
      popoverEl.querySelectorAll('[data-boost-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const f = Number(btn.dataset.boostPreset);
          setBoost(f);
          if (rangeEl) rangeEl.value = String(Math.round(f * 100));
          if (valEl) valEl.textContent = Math.round(f * 100) + '%';
          syncPresetHighlight(f);
        });
      });
    });
  }

  $('speedBtn').addEventListener('click', e => {
    e.stopPropagation();
    const speeds = [0.75, 1, 1.25, 1.5, 2];
    showPopoverAt($('speedBtn'), `
      <div class="menu-label">Playback Speed</div>
      ${speeds.map(sp => `<button class="menu-item ${state.playbackRate === sp ? 'active' : ''}" data-speed="${sp}">${sp}× ${sp === 1 ? '(Normal)' : ''}</button>`).join('')}
    `);
    popoverEl.querySelectorAll('[data-speed]').forEach(b => {
      b.addEventListener('click', () => {
        state.playbackRate = Number(b.dataset.speed);
        audio.setPlaybackRate(state.playbackRate);
        saveState();
        updatePlayerUI();
        hideOverlays();
        toast(`Speed set to ${state.playbackRate}×`);
      });
    });
  });

  $('sleepTimerBtn').addEventListener('click', e => {
    e.stopPropagation();
    showPopoverAt($('sleepTimerBtn'), `
      <div class="menu-label">Sleep Timer</div>
      ${[5, 15, 30, 45, 60].map(m => `<button class="menu-item" data-sleep="${m}">${m} minutes</button>`).join('')}
      <button class="menu-item" data-sleep="end-of-track">End of current track</button>
      ${runtime.sleepTimerEnd ? `<div class="menu-sep"></div><button class="menu-item danger" data-sleep="0">Turn off timer</button>` : ''}
    `);
    popoverEl.querySelectorAll('[data-sleep]').forEach(b => {
      b.addEventListener('click', () => {
        const v = b.dataset.sleep;
        setSleepTimer(v === 'end-of-track' ? v : Number(v));
        hideOverlays();
      });
    });
  });

  // Right Panel Delegation
  rightPanel.addEventListener('click', e => {
    const tab = e.target.closest('.right-tab');
    if (tab) {
      runtime.rightTab = tab.dataset.rtab;
      renderRightPanel();
      updatePlayerUI();
      return;
    }
    const jump = e.target.closest('[data-rtab-jump]');
    if (jump) {
      runtime.rightTab = jump.dataset.rtabJump;
      renderRightPanel();
      return;
    }
    const viz = e.target.closest('[data-viz-style]');
    if (viz) {
      state.vizStyle = viz.dataset.vizStyle;
      saveState();
      renderRightPanel();
      return;
    }
    if (e.target.closest('#panelOpenEqBtn')) {
      openEqModal();
      return;
    }
    if (e.target.closest('#clearQueueBtn')) {
      runtime.userQueue = [];
      renderRightPanel();
      toast('Cleared Up Next queue');
      return;
    }
    const remQ = e.target.closest('[data-remove-queue]');
    if (remQ) {
      e.stopPropagation();
      runtime.userQueue.splice(Number(remQ.dataset.removeQueue), 1);
      renderRightPanel();
      return;
    }
    const qPlayIdx = e.target.closest('[data-queue-play-idx]');
    if (qPlayIdx) {
      const idx = Number(qPlayIdx.dataset.queuePlayIdx);
      const id = runtime.userQueue.splice(idx, 1)[0];
      if (id) loadTrackById(id, { autoplay: true });
      return;
    }
    const ly = e.target.closest('[data-lyric-time]');
    if (ly) {
      audio.seek(Number(ly.dataset.lyricTime));
      if (!audio.isPlaying) togglePlayPause();
      return;
    }
    const like = e.target.closest('[data-like-id]');
    if (like) {
      toggleLike(like.dataset.likeId);
      return;
    }
    const fol = e.target.closest('[data-follow-artist]');
    if (fol) {
      toggleFollowArtist(fol.dataset.followArtist);
      renderRightPanel();
      return;
    }
    const al = e.target.closest('[data-artist-link]');
    if (al) {
      navigate({ view: 'artist', id: al.dataset.artistLink });
      return;
    }
    const qi = e.target.closest('.queue-item[data-track-id]');
    if (qi) {
      loadTrackById(qi.dataset.trackId, { autoplay: true });
    }
  });

  // Fullscreen Controls
  $('closeFullscreenBtn').addEventListener('click', closeFullscreen);
  $('fsPlayPauseBtn').addEventListener('click', togglePlayPause);
  $('fsPrevBtn').addEventListener('click', prevTrack);
  $('fsNextBtn').addEventListener('click', () => nextTrack(false));
  $('fsShuffleBtn').addEventListener('click', toggleShuffle);
  $('fsRepeatBtn').addEventListener('click', cycleRepeat);
  fsOverlay.addEventListener('click', e => {
    const mode = e.target.closest('[data-fs-mode]');
    if (mode) setFullscreenMode(mode.dataset.fsMode);
    const vs = e.target.closest('[data-viz-style]');
    if (vs) {
      state.vizStyle = vs.dataset.vizStyle;
      saveState();
      fsOverlay.querySelectorAll('[data-viz-style]').forEach(b => b.classList.toggle('active', b.dataset.vizStyle === state.vizStyle));
    }
    const ly = e.target.closest('[data-lyric-time]');
    if (ly) audio.seek(Number(ly.dataset.lyricTime));
  });

  // Mobile Nav
  document.querySelectorAll('.mobile-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mnav;
      if (m === 'home') navigate({ view: 'home' });
      else if (m === 'local') navigate({ view: 'local' });
      else if (m === 'scan') openMobileAutoScanModal();
      else if (m === 'search') navigate({ view: 'search' });
      else if (m === 'library') navigate({ view: 'library' });
    });
  });

  function toggleFollowArtist(aid) {
    const idx = state.followedArtistIds.indexOf(aid);
    const ar = getArtist(aid);
    if (idx >= 0) {
      state.followedArtistIds.splice(idx, 1);
      toast(`Unfollowed ${ar.name}`);
    } else {
      state.followedArtistIds.push(aid);
      toast(`Following ${ar.name}`, 'success');
    }
    saveState();
    renderLibrary();
  }

  // Main Viewport Delegated Events
  mainContent.addEventListener('click', e => {
    const homeFilter = e.target.closest('[data-home-filter]');
    if (homeFilter) {
      runtime.homeFilter = homeFilter.dataset.homeFilter;
      renderHomeView();
      return;
    }

    const navView = e.target.closest('[data-nav-view]');
    if (navView) {
      navigate({ view: navView.dataset.navView });
      return;
    }

    if (e.target.closest('#clearRecentSearchesBtn')) {
      state.recentSearches = [];
      saveState();
      renderSearchView();
      return;
    }

    if (e.target.closest('#refreshTrendingBtn')) {
      loadOnlineTrending(true);
      return;
    }
    const provBtn = e.target.closest('[data-online-provider]');
    if (provBtn) {
      const next = provBtn.dataset.onlineProvider;
      if (runtime.onlineProvider !== next) {
        runtime.onlineProvider = next;
        onlineSearchTracks.length = 0;
        if (runtime.searchQuery.trim()) {
          renderSearchView();
          scheduleOnlineSearch();
        } else {
          renderSearchView();
        }
      }
      return;
    }
    const searchTerm = e.target.closest('[data-search-term]');
    if (searchTerm) {
      globalSearchInput.value = searchTerm.dataset.searchTerm;
      runtime.searchQuery = searchTerm.dataset.searchTerm;
      searchClearBtn.classList.remove('hidden');
      renderSearchView();
      scheduleOnlineSearch();
      return;
    }

    if (e.target.closest('#libPageCreatePlBtn')) {
      openPlaylistModal(null);
      return;
    }
    if (e.target.closest('#serverRescanAllBtn')) {
      rescanAllServerFolders();
      return;
    }
    if (e.target.closest('[data-load-more-tracks]')) {
      runtime.trackTableLimit = (Number(runtime.trackTableLimit) || 200) + 300;
      renderMainView();
      return;
    }

    if (e.target.closest('#localViewUploadBtn') || e.target.closest('#localDropzoneFilesBtn')) {
      $('localFileInput').click();
      return;
    }
    if (e.target.closest('#localAutoScanBtn')) {
      openMobileAutoScanModal();
      return;
    }
    if (e.target.closest('#localOpenFolderBtn') || e.target.closest('#localDropzoneFolderBtn')) {
      openLocalFolder();
      return;
    }
    if (e.target.closest('#localBrowsePathBtn')) {
      openServerFolderBrowser();
      return;
    }
    if (e.target.closest('[data-nav-back]')) {
      if (runtime.historyPos > 0) {
        runtime.historyPos--;
        navigate(currentRoute(), false);
      } else {
        navigate({ view: 'home' });
      }
      return;
    }
    if (e.target.closest('[data-back-local-hub]')) {
      navigate({ view: 'local' });
      return;
    }
    const sfBtn = e.target.closest('[data-subfolder-filter]');
    if (sfBtn) {
      runtime.activeSubfolder = sfBtn.dataset.subfolderFilter;
      renderMainView();
      return;
    }
    const reconBtn = e.target.closest('[data-reconnect-folder]');
    if (reconBtn) {
      e.stopPropagation();
      reconnectFolder(reconBtn.dataset.reconnectFolder, false);
      return;
    }
    const rescanBtn = e.target.closest('[data-rescan-folder]');
    if (rescanBtn) {
      e.stopPropagation();
      rescanFolder(rescanBtn.dataset.rescanFolder);
      return;
    }
    const remFldBtn = e.target.closest('[data-remove-folder]');
    if (remFldBtn) {
      e.stopPropagation();
      removeFolder(remFldBtn.dataset.removeFolder);
      return;
    }
    const playFldBtn = e.target.closest('[data-play-folder]');
    if (playFldBtn) {
      e.stopPropagation();
      const fld = getFolder(playFldBtn.dataset.playFolder);
      if (fld) {
        if (fld.needsPermission) reconnectFolder(fld.id, true);
        else {
          const ids = (runtime.activeSubfolder !== '__all__' && currentRoute().folderId === fld.id)
            ? fld.trackIds.filter(id => {
              const t = getTrack(id);
              return t && t.subfolder === runtime.activeSubfolder;
            })
            : fld.trackIds;
          const ctxLabel = (runtime.activeSubfolder !== '__all__' && currentRoute().folderId === fld.id)
            ? `${fld.name} / ${runtime.activeSubfolder}`
            : fld.name;
          playContext(ids, null, ctxLabel);
        }
      }
      return;
    }
    const openFldCard = e.target.closest('[data-open-folder]');
    if (openFldCard) {
      const fldId = openFldCard.dataset.openFolder;
      navigate({ view: 'local', folderId: fldId });
      return;
    }
    if (e.target.closest('#toggleArtistMoreBtn')) {
      runtime.artistShowAll = !runtime.artistShowAll;
      renderMainView();
      return;
    }

    // Sort table header
    const sortBtn = e.target.closest('[data-sort-key]');
    if (sortBtn) {
      const k = sortBtn.dataset.sortKey;
      if (runtime.playlistSort.key === k) {
        runtime.playlistSort.dir = runtime.playlistSort.dir === 'asc' ? 'desc' : 'asc';
      } else {
        runtime.playlistSort = { key: k, dir: 'asc' };
      }
      renderMainView();
      return;
    }

    // Quick play FAB on cards / hero
    const qp = e.target.closest('[data-quick-play-type]');
    if (qp) {
      e.stopPropagation();
      const type = qp.dataset.quickPlayType;
      const id = qp.dataset.quickPlayId;
      if (type === 'playlist') {
        const pl = getPlaylist(id);
        if (pl) playContext(pl.trackIds, null, pl.name);
      } else if (type === 'liked') {
        playContext(state.likedIds, null, 'Liked Songs');
      } else if (type === 'local') {
        playContext(localTracks.map(t => t.id), null, 'Local Files');
      } else if (type === 'folder') {
        const fld = getFolder(id);
        if (fld) {
          if (fld.needsPermission) reconnectFolder(fld.id, true);
          else playContext(fld.trackIds, null, fld.name);
        }
      } else if (type === 'album') {
        const al = getAlbum(id);
        playContext(DATA.TRACKS.filter(t => t.albumId === id).map(t => t.id), null, al.title);
      } else if (type === 'artist') {
        const a = getArtist(id);
        playContext(DATA.TRACKS.filter(t => t.artistId === id).map(t => t.id), null, a.name);
      } else if (type === 'genre') {
        const audG = AUDIUS_GENRE_MAP[id];
        const live = audG ? onlineGenreCache.get(audG) : null;
        const ids = (live && live.length)
          ? live.map(t => t.id)
          : DATA.TRACKS.filter(t => t.genre === id || (id === 'Podcasts' && t.type === 'podcast')).map(t => t.id);
        playContext(ids, null, id);
      } else if (type === 'track') {
        const clicked = getTrack(id);
        const list = (clicked && clicked.provider && onlineSearchTracks.some(t => t.id === id))
          ? onlineSearchTracks.map(t => t.id)
          : ((clicked && clicked.provider && onlineTrendingTracks.some(t => t.id === id))
            ? onlineTrendingTracks.map(t => t.id)
            : allTracks().map(t => t.id));
        playContext(list, id, clicked && clicked.provider === 'audius' ? 'Audius Free Music' : (clicked && clicked.provider === 'itunes' ? 'iTunes Previews' : 'Now Playing'));
      }
      return;
    }

    // Like button
    const likeBtn = e.target.closest('[data-like-id]');
    if (likeBtn) {
      e.stopPropagation();
      toggleLike(likeBtn.dataset.likeId);
      return;
    }

    // Track more menu (...)
    const moreBtn = e.target.closest('[data-track-more]');
    if (moreBtn) {
      e.stopPropagation();
      const r = moreBtn.getBoundingClientRect();
      showTrackContextMenu(r.left, r.bottom + 4, moreBtn.dataset.trackMore, moreBtn.dataset.trackPl || null);
      return;
    }

    // Playlist actions
    const pinPl = e.target.closest('[data-pin-pl]');
    if (pinPl) {
      const pl = getPlaylist(pinPl.dataset.pinPl);
      if (pl) {
        pl.pinned = !pl.pinned;
        saveState();
        renderLibrary();
        renderMainView();
        toast(pl.pinned ? `Pinned "${pl.name}"` : `Unpinned "${pl.name}"`);
      }
      return;
    }
    const editPl = e.target.closest('[data-edit-pl]');
    if (editPl) { openPlaylistModal(editPl.dataset.editPl); return; }
    const saveAsPlBtn = e.target.closest('[data-save-as-playlist]');
    if (saveAsPlBtn) {
      const r = currentRoute();
      const folder = r.folderId ? getFolder(r.folderId) : null;
      const base = folder ? folder.trackIds.map(getTrack).filter(Boolean) : localTracks;
      const ids = (runtime.activeSubfolder === '__all__'
        ? base
        : (runtime.activeSubfolder === '__added__' ? base.filter(t => !t.folderId) : base.filter(t => t.subfolder === runtime.activeSubfolder))
      ).map(t => t.id);
      openPlaylistModal(null, ids);
      return;
    }
    const plAddFiles = e.target.closest('[data-pl-add-files]');
    if (plAddFiles) {
      const plId = plAddFiles.dataset.plAddFiles;
      runtime.pendingPlaylistFileCallback = addedIds => {
        const pl = getPlaylist(plId);
        if (!pl) return;
        let addedCount = 0;
        addedIds.forEach(id => {
          const tr = getTrack(id);
          if (tr) rememberSavedTrack(tr);
          if (!pl.trackIds.includes(id)) {
            pl.trackIds.push(id);
            addedCount++;
          }
        });
        saveState();
        renderLibrary();
        renderMainView();
        toast(addedCount ? `Added ${addedCount} audio file${addedCount === 1 ? '' : 's'} to "${pl.name}"` : 'Already in playlist', addedCount ? 'success' : '');
      };
      $('playlistAudioFileInput').click();
      return;
    }
    const addSongsFilterBtn = e.target.closest('[data-add-songs-filter]');
    if (addSongsFilterBtn) {
      runtime.addSongsFilter = addSongsFilterBtn.dataset.addSongsFilter;
      renderMainView();
      return;
    }
    const expPl = e.target.closest('[data-export-pl]');
    if (expPl) {
      const pl = getPlaylist(expPl.dataset.exportPl);
      if (pl) {
        exportPlaylistJson(pl);
        toast(`Saved "${pl.name}.json"`, 'success');
      }
      return;
    }
    const expM3u = e.target.closest('[data-export-m3u]');
    if (expM3u) {
      const pl = getPlaylist(expM3u.dataset.exportM3u);
      if (pl) {
        exportPlaylistM3u(pl);
        toast(`Saved "${pl.name}.m3u"`, 'success');
      }
      return;
    }
    const dupPl = e.target.closest('[data-dup-pl]');
    if (dupPl) {
      const pl = getPlaylist(dupPl.dataset.dupPl);
      if (pl) {
        const copy = clone(pl);
        copy.id = uid('pl');
        copy.name = pl.name + ' (Copy)';
        copy.pinned = false;
        state.playlists.unshift(copy);
        saveState();
        renderLibrary();
        navigate({ view: 'playlist', id: copy.id });
        toast(`Duplicated "${pl.name}"`, 'success');
      }
      return;
    }
    const delPl = e.target.closest('[data-del-pl]');
    if (delPl) {
      const id = delPl.dataset.delPl;
      const pl = getPlaylist(id);
      if (!pl) return;
      state.playlists = state.playlists.filter(p => p.id !== id);
      saveState();
      renderLibrary();
      navigate({ view: 'home' });
      toast(`Deleted "${pl.name}"`);
      return;
    }
    const addToPl = e.target.closest('[data-add-to-pl]');
    if (addToPl) {
      e.stopPropagation();
      const pl = getPlaylist(addToPl.dataset.addToPl);
      const tid = addToPl.dataset.addTrack;
      if (pl && !pl.trackIds.includes(tid)) {
        const addedT = getTrack(tid);
        if (addedT) rememberSavedTrack(addedT);
        pl.trackIds.push(tid);
        saveState();
        renderLibrary();
        renderMainView();
        toast(`Added to "${pl.name}"`, 'success');
      }
      return;
    }

    // Album save & Artist follow
    const saveAl = e.target.closest('[data-save-album]');
    if (saveAl) {
      const id = saveAl.dataset.saveAlbum;
      const idx = state.savedAlbumIds.indexOf(id);
      if (idx >= 0) {
        state.savedAlbumIds.splice(idx, 1);
        toast('Removed album from Library');
      } else {
        state.savedAlbumIds.push(id);
        toast('Saved album to Library', 'success');
      }
      saveState();
      renderLibrary();
      renderMainView();
      return;
    }
    const folAr = e.target.closest('[data-follow-artist]');
    if (folAr) {
      toggleFollowArtist(folAr.dataset.followArtist);
      renderMainView();
      return;
    }

    // Artist / Album inline links
    const arLink = e.target.closest('[data-artist-link]');
    if (arLink && arLink.dataset.artistLink !== 'local') {
      e.stopPropagation();
      navigate({ view: 'artist', id: arLink.dataset.artistLink });
      return;
    }
    const alLink = e.target.closest('[data-album-link]');
    if (alLink && alLink.dataset.albumLink !== 'local-al') {
      e.stopPropagation();
      navigate({ view: 'album', id: alLink.dataset.albumLink });
      return;
    }

    // Settings controls
    const accBtn = e.target.closest('[data-set-accent]');
    if (accBtn) {
      state.accentColor = accBtn.dataset.setAccent;
      applyAccent(state.accentColor);
      saveState();
      renderMainView();
      toast('Theme accent updated', 'success');
      return;
    }
    if (e.target.closest('#toggleThemeBtn')) {
      toggleTheme();
      return;
    }
    const boostPresetBtn = e.target.closest('[data-set-boost]');
    if (boostPresetBtn) {
      const f = Number(boostPresetBtn.dataset.setBoost);
      setBoost(f);
      const rEl = $('settingsBoostRange');
      const vEl = $('settingsBoostVal');
      if (rEl) rEl.value = String(Math.round(f * 100));
      if (vEl) {
        vEl.textContent = Math.round(f * 100) + '%';
        vEl.style.color = f > 1 ? 'var(--accent)' : 'var(--text-primary)';
      }
      return;
    }
    if (e.target.closest('#toggleNormalizeBtn')) {
      state.normalize = !state.normalize;
      audio.setNormalize(state.normalize);
      saveState();
      renderSettingsView();
      return;
    }
    if (e.target.closest('#toggleAutoplayBtn')) {
      state.autoplay = !state.autoplay;
      saveState();
      renderSettingsView();
      return;
    }
    if (e.target.closest('#toggleExtPromptBtn')) {
      state.extPromptEnabled = !(state.extPromptEnabled !== false);
      if (state.extPromptEnabled) state.extPromptDismissed = false;
      saveState();
      window.dispatchEvent(new CustomEvent('noappmusic:prefs-changed'));
      renderSettingsView();
      return;
    }
    if (e.target.closest('#toggleMiniTabBtn')) {
      state.miniTabEnabled = !(state.miniTabEnabled !== false);
      saveState();
      window.dispatchEvent(new CustomEvent('noappmusic:prefs-changed'));
      renderSettingsView();
      return;
    }
    if (e.target.closest('#toggleAlwaysOnTopBtn')) {
      state.alwaysOnTopEnabled = !(state.alwaysOnTopEnabled !== false);
      saveState();
      window.dispatchEvent(new CustomEvent('noappmusic:prefs-changed'));
      renderSettingsView();
      return;
    }
    if (e.target.closest('#toggleExtSyncBtn')) {
      state.extSyncEnabled = !(state.extSyncEnabled !== false);
      saveState();
      window.dispatchEvent(new CustomEvent('noappmusic:prefs-changed'));
      renderSettingsView();
      return;
    }
    if (e.target.closest('#extInstallGuideBtn')) {
      openModal(`
        <div class="modal-header">
          <h2>Install Browser Extension</h2>
          <button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;color:var(--text-secondary);line-height:1.55">
          <p><strong style="color:var(--text-primary)">1.</strong> Download and unzip <code style="font-family:var(--font-mono)">noappmusic-extension.zip</code>.</p>
          <p><strong style="color:var(--text-primary)">2.</strong> Open <code style="font-family:var(--font-mono)">chrome://extensions</code> (or <code style="font-family:var(--font-mono)">edge://extensions</code>) and turn on <strong>Developer mode</strong>.</p>
          <p><strong style="color:var(--text-primary)">3.</strong> Click <strong>Load unpacked</strong> and select the unzipped folder. Refresh this page to connect.</p>
        </div>
        <div class="modal-actions">
          <a href="/noappmusic-extension.zip" download="noappmusic-extension.zip" class="btn-primary" style="text-decoration:none">Download .zip</a>
          <button class="btn-secondary" id="modalCancelBtn">Close</button>
        </div>
      `);
      const mc = $('modalCloseBtn'); if (mc) mc.addEventListener('click', closeModal);
      const mca = $('modalCancelBtn'); if (mca) mca.addEventListener('click', closeModal);
      return;
    }
    if (e.target.closest('#settingsOpenEqBtn')) { openEqModal(); return; }
    if (e.target.closest('#settingsRefreshCacheBtn')) {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'REFRESH_CACHE' });
        toast('Refreshing offline cache…');
      } else {
        registerServiceWorker();
        toast('Caching app shell for offline use…');
      }
      return;
    }
    if (e.target.closest('#settingsExportBtn')) {
      downloadJson('noappmusic-backup.json', state);
      toast('Backup exported!', 'success');
      return;
    }
    if (e.target.closest('#settingsResetBtn')) {
      localStorage.removeItem(STORAGE_KEY);
      Object.assign(state, getDefaultState());
      applyAccent(state.accentColor);
      applyTheme(state.theme);
      updateNotifUI();
      renderLibrary();
      navigate({ view: 'home' });
      toast('All local data reset');
      return;
    }

    // Click on track row -> play immediately
    const row = e.target.closest('[data-track-id]');
    if (row && !e.target.closest('button')) {
      const tid = row.dataset.trackId;
      const ctxName = row.dataset.ctxName || 'Library';
      const rows = Array.from(mainContent.querySelectorAll('.track-row[data-track-id]')).map(el => el.dataset.trackId);
      playContext(rows.length ? rows : [tid], tid, ctxName);
      return;
    }

    // Open card navigation
    const open = e.target.closest('[data-open-type]');
    if (open) {
      const type = open.dataset.openType;
      const id = open.dataset.openId;
      if (type === 'track') {
        const clicked = getTrack(id);
        const list = (clicked && clicked.provider && onlineTrendingTracks.some(t => t.id === id))
          ? onlineTrendingTracks.map(t => t.id)
          : allTracks().map(t => t.id);
        playContext(list, id, clicked && clicked.provider === 'audius' ? 'Audius Free Music' : 'Home');
      } else if (type === 'liked') {
        navigate({ view: 'liked' });
      } else if (type === 'local') {
        navigate({ view: 'local' });
      } else if (type === 'folder') {
        navigate({ view: 'local', folderId: id });
      } else if (type === 'wrapped') {
        navigate({ view: 'wrapped' });
      } else {
        navigate({ view: type, id });
      }
    }
  });

  // Detail filter input inside Liked / Playlist views
  mainContent.addEventListener('input', e => {
    if (e.target.id === 'detailFilterInput') {
      runtime.playlistFilterText = e.target.value;
      const pos = e.target.selectionStart;
      renderMainView();
      const nf = $('detailFilterInput');
      if (nf) {
        nf.focus();
        nf.setSelectionRange(pos, pos);
      }
    } else if (e.target.id === 'addSongsSearchInput') {
      runtime.addSongsSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderMainView();
      const nf = $('addSongsSearchInput');
      if (nf) {
        nf.focus();
        nf.setSelectionRange(pos, pos);
      }
    }
  });

  // Hover ambient glow on Quick Cards
  mainContent.addEventListener('mouseover', e => {
    const qc = e.target.closest('.quick-card[data-hover-color]');
    if (qc && currentRoute().view === 'home') {
      setAmbient(qc.dataset.hoverColor);
    }
  });

  // Right-click Context Menu on any track row
  mainContent.addEventListener('contextmenu', e => {
    const row = e.target.closest('[data-track-id]');
    if (!row) return;
    e.preventDefault();
    showTrackContextMenu(e.clientX, e.clientY, row.dataset.trackId, row.dataset.playlistId || null);
  });

  // Drag-and-drop track reordering inside Playlists
  mainContent.addEventListener('dragstart', e => {
    const row = e.target.closest('.track-row[data-drag-idx]');
    if (!row) return;
    runtime.dragPlaylistTrackIdx = Number(row.dataset.dragIdx);
    row.classList.add('dragging');
  });
  mainContent.addEventListener('dragend', e => {
    const row = e.target.closest('.track-row');
    if (row) row.classList.remove('dragging');
    mainContent.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    runtime.dragPlaylistTrackIdx = null;
  });
  mainContent.addEventListener('dragover', e => {
    const row = e.target.closest('.track-row[data-drag-idx]');
    if (!row || runtime.dragPlaylistTrackIdx === null) return;
    e.preventDefault();
    mainContent.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    row.classList.add('drag-over');
  });
  mainContent.addEventListener('drop', e => {
    const row = e.target.closest('.track-row[data-drag-idx]');
    if (!row || runtime.dragPlaylistTrackIdx === null) return;
    e.preventDefault();
    const toIdx = Number(row.dataset.dragIdx);
    const fromIdx = runtime.dragPlaylistTrackIdx;
    const plId = row.dataset.playlistId;
    const pl = getPlaylist(plId);
    if (pl && fromIdx !== toIdx) {
      const [moved] = pl.trackIds.splice(fromIdx, 1);
      pl.trackIds.splice(toIdx, 0, moved);
      saveState();
      renderMainView();
      toast('Playlist order updated');
    }
    runtime.dragPlaylistTrackIdx = null;
  });

  // Footer links inside main scroll viewport
  document.querySelectorAll('[data-footer-action]').forEach(a => {
    a.addEventListener('click', e => {
      const act = a.dataset.footerAction;
      if (act === 'source' || act === 'github') return;
      e.preventDefault();
      if (act === 'wrapped') navigate({ view: 'wrapped' });
      else if (act === 'settings') navigate({ view: 'settings' });
      else if (act === 'eq') openEqModal();
      else if (act === 'visualizer') openRightPanel('viz');
      else if (act === 'local') navigate({ view: 'local' });
      else if (act === 'shortcuts') openShortcutsModal();
      else if (act === 'sleep') $('sleepTimerBtn').click();
      else if (act === 'export') {
        downloadJson('noappmusic-backup.json', state);
        toast('Library exported as JSON', 'success');
      } else if (act === 'artists') navigate({ view: 'artist', id: 'a-mika' });
      else if (act === 'about') {
        openModal(`
          <div class="modal-header"><h2>About NoAppMusic</h2><button class="icon-btn" id="modalCloseBtn">${ICONS.close}</button></div>
          <p style="color:var(--text-secondary);line-height:1.6">NoAppMusic is a local-first, offline-ready web music player built with pure HTML5, CSS3, JavaScript, and the Web Audio API. Open any folder on your computer to play MP3, FLAC, WAV, M4A, OGG, AAC, and OPUS files directly with zero uploads — even without internet. Includes a 5-band Graphic EQ, 4-mode Canvas Visualizer, synced lyrics, playlists with drag-and-drop reordering, sleep timer, playback speed, Listening Stats, and optional online discovery.</p>
          <p style="margin-top:14px;color:var(--text-primary);font-size:13.5px;font-weight:600">Made by <a href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline">Shivam Gupta</a> · <a href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline">OpnixLabs</a></p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
            <a class="filter-pill" href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer" style="text-decoration:none">opnixlabs.com</a>
            <a class="filter-pill" href="https://opnixlabs.in" target="_blank" rel="noopener noreferrer" style="text-decoration:none">opnixlabs.in</a>
            <a class="filter-pill" href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer" style="text-decoration:none">shivam-gupta.in</a>
            <a class="filter-pill" href="https://truehook.opnixlabs.com" target="_blank" rel="noopener noreferrer" style="text-decoration:none">truehook.opnixlabs.com</a>
          </div>
          <div class="modal-actions"><button class="btn-primary" id="modalCancelBtn">Awesome!</button></div>
        `);
        $('modalCloseBtn').addEventListener('click', closeModal);
        $('modalCancelBtn').addEventListener('click', closeModal);
      }
    });
  });

  // Global window file drop overlay
  let dragDepth = 0;
  window.addEventListener('dragenter', e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      dragDepth++;
      $('dropOverlay').classList.remove('hidden');
    }
  });
  window.addEventListener('dragover', e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) $('dropOverlay').classList.add('hidden');
  });
  window.addEventListener('drop', e => {
    if (e.dataTransfer && ((e.dataTransfer.items && e.dataTransfer.items.length) || (e.dataTransfer.files && e.dataTransfer.files.length))) {
      e.preventDefault();
      dragDepth = 0;
      $('dropOverlay').classList.add('hidden');
      handleGlobalDrop(e.dataTransfer);
    }
  });

  // Close overlays on outside click
  document.addEventListener('click', e => {
    if (!e.target.closest('#popover') && !e.target.closest('#notifBtn') && !e.target.closest('#speedBtn') && !e.target.closest('#sleepTimerBtn') && !e.target.closest('#boostBtn')) {
      popoverEl.classList.add('hidden');
    }
    if (!e.target.closest('#contextMenu')) {
      contextMenuEl.classList.add('hidden');
    }
  });
  modalBackdrop.addEventListener('click', e => {
    if (e.target === modalBackdrop) closeModal();
  });

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', e => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (e.key === 'Escape') {
      closeModal();
      closeMobileSidebar();
      hideOverlays();
      if (runtime.fullscreenOpen) closeFullscreen();
      return;
    }

    const combo = eventToCombo(e);
    if (!combo) return;

    // Allow search focus shortcut even when typing
    if (combo === getShortcutCombo('search')) {
      e.preventDefault();
      globalSearchInput.focus();
      return;
    }
    if (typing) return;

    // Never intercept browser reload combos (Ctrl+R / Ctrl+Shift+R / Cmd+R / Cmd+Shift+R)
    // unless the user explicitly rebound an action to that exact combo.
    if (combo === getShortcutCombo('playPause')) { e.preventDefault(); togglePlayPause(); }
    else if (combo === getShortcutCombo('nextTrack')) nextTrack(false);
    else if (combo === getShortcutCombo('prevTrack')) prevTrack();
    else if (combo === getShortcutCombo('seekForward')) audio.seek(audio.getCurrentTime() + 5);
    else if (combo === getShortcutCombo('seekBack')) audio.seek(audio.getCurrentTime() - 5);
    else if (combo === getShortcutCombo('volUp')) {
      e.preventDefault();
      state.volume = Math.min(1, +(state.volume + 0.05).toFixed(2));
      state.muted = false;
      audio.setVolume(state.volume); audio.setMuted(false); saveState(); updatePlayerUI();
    } else if (combo === getShortcutCombo('volDown')) {
      e.preventDefault();
      state.volume = Math.max(0, +(state.volume - 0.05).toFixed(2));
      audio.setVolume(state.volume); saveState(); updatePlayerUI();
    } else if (combo === getShortcutCombo('mute')) {
      state.muted = !state.muted; audio.setMuted(state.muted); saveState(); updatePlayerUI();
    } else if (combo === getShortcutCombo('shuffle')) toggleShuffle();
    else if (combo === getShortcutCombo('repeat')) cycleRepeat();
    else if (combo === getShortcutCombo('like')) toggleLike(runtime.currentTrackId);
    else if (combo === getShortcutCombo('queue')) openRightPanel('queue');
    else if (combo === getShortcutCombo('lyrics')) openRightPanel('lyrics');
    else if (combo === getShortcutCombo('viz')) openRightPanel('viz');
    else if (combo === getShortcutCombo('eq')) openEqModal();
    else if (combo === getShortcutCombo('fullscreen')) runtime.fullscreenOpen ? closeFullscreen() : openFullscreen();
    else if (combo === getShortcutCombo('shortcuts')) openShortcutsModal();
    else if (combo === getShortcutCombo('searchAlt')) { e.preventDefault(); globalSearchInput.focus(); }
  });

  // Keep background & lock-screen playback resilient across app switches and wakeups
  function handleAppVisibilityOrFocus() {
    if (typeof audio.resumeIfInterrupted === 'function') {
      audio.resumeIfInterrupted();
    }
    const t = getTrack(runtime.currentTrackId);
    if (t) {
      syncMediaSession(t);
      if (audio.isPlaying) {
        updateMediaPositionState(audio.getCurrentTime(), audio.getDuration());
      }
    }
    if (!document.hidden && audio.track) {
      updateProgressUI(audio.getCurrentTime(), audio.getDuration());
      updatePlayerUI();
    }
  }
  document.addEventListener('visibilitychange', handleAppVisibilityOrFocus);
  window.addEventListener('pageshow', handleAppVisibilityOrFocus);
  window.addEventListener('focus', handleAppVisibilityOrFocus);

  // Online / Offline listeners
  window.addEventListener('online', () => {
    runtime.isOnline = true;
    updateOfflineStatusUI();
    toast('Back online — optional discovery is available again', 'success');
    if (currentRoute().view === 'home' || currentRoute().view === 'search' || currentRoute().view === 'settings') renderMainView();
  });
  window.addEventListener('offline', () => {
    runtime.isOnline = false;
    updateOfflineStatusUI();
    toast('You are offline — local folders & offline mixes keep playing');
    if (currentRoute().view === 'home' || currentRoute().view === 'search' || currentRoute().view === 'settings') renderMainView();
  });

  // =========================================================================
  // Browser Extension & Mini-Player Bridge
  // =========================================================================
  function getBridgeState() {
    const t = getTrack(runtime.currentTrackId) || DATA.TRACKS[0];
    return {
      title: t ? t.title : 'Nothing playing',
      artist: t ? trackArtistName(t) : 'NoAppMusic Local',
      cover: t ? t.cover : '/image/img1.jpg',
      isPlaying: !!audio.isPlaying,
      currentTime: audio.getCurrentTime() || 0,
      duration: audio.getDuration() || (t ? t.duration : 0) || 0,
      shuffle: !!state.shuffle,
      repeat: state.repeat || 'off',
      liked: !!(t && state.likedIds.includes(t.id)),
      muted: !!state.muted,
      volume: Number(state.volume ?? 0.72),
      volumeBoost: Number(state.volumeBoost || 1),
      theme: state.theme || 'dark',
      extPromptEnabled: state.extPromptEnabled !== false,
      extPromptDismissed: !!state.extPromptDismissed,
      miniTabEnabled: state.miniTabEnabled !== false,
      alwaysOnTopEnabled: state.alwaysOnTopEnabled !== false,
      extSyncEnabled: state.extSyncEnabled !== false
    };
  }

  function execBridgeCommand(command, value) {
    if (command === 'playPause') togglePlayPause();
    else if (command === 'prev') prevTrack();
    else if (command === 'next') nextTrack(false);
    else if (command === 'toggleShuffle') toggleShuffle();
    else if (command === 'cycleRepeat') cycleRepeat();
    else if (command === 'toggleLike') toggleLike(runtime.currentTrackId);
    else if (command === 'toggleMute') {
      state.muted = !state.muted;
      audio.setMuted(state.muted);
      saveState();
      updatePlayerUI();
    } else if (command === 'setVolume') {
      const v = Math.max(0, Math.min(1, Number(value)));
      state.volume = v;
      state.muted = v === 0;
      audio.setVolume(v);
      audio.setMuted(state.muted);
      saveState();
      updatePlayerUI();
    } else if (command === 'setBoost') {
      setBoost(Number(value));
    } else if (command === 'seek') {
      audio.seek(Number(value) || 0);
    } else if (command === 'toggleTheme') {
      toggleTheme();
    } else if (command === 'dismissExtPrompt') {
      state.extPromptDismissed = true;
      saveState();
      window.dispatchEvent(new CustomEvent('noappmusic:prefs-changed'));
    } else if (command === 'openMiniTab') {
      window.dispatchEvent(new CustomEvent('noappmusic:open-mini-tab'));
    } else if (command === 'openSettings') {
      navigate({ view: 'settings' });
    }
    return getBridgeState();
  }

  window.__NOAPPMUSIC_BRIDGE__ = {
    getState: getBridgeState,
    exec: execBridgeCommand
  };

  window.addEventListener('message', event => {
    if (event.source !== window || !event.data || event.data.source !== 'noappmusic-ext') return;
    if (event.data.type === 'GET_STATE' || event.data.type === 'COMMAND') {
      if (state.extSyncEnabled === false) {
        window.postMessage({ source: 'noappmusic-app', reqId: event.data.reqId, state: null }, '*');
        return;
      }
      const nextState = event.data.type === 'COMMAND'
        ? execBridgeCommand(event.data.command, event.data.value)
        : getBridgeState();
      window.postMessage({ source: 'noappmusic-app', reqId: event.data.reqId, state: nextState }, '*');
    }
  });

  function applySiteContent(content) {
    if (!content || typeof content !== 'object') return;
    runtime.siteContent = content;
    try {
      localStorage.setItem('noappmusic_site_content_v1', JSON.stringify(content));
    } catch {
      // Ignore storage quota errors
    }

    // Apply brand name, logo & accent color when provided
    if (content.brand) {
      if (typeof content.brand.name === 'string' && content.brand.name.trim()) {
        document.querySelectorAll('.brand-name').forEach(el => {
          el.textContent = content.brand.name.trim();
        });
      }
      if (typeof content.brand.logoUrl === 'string' && /^https?:\/\/|^\//i.test(content.brand.logoUrl.trim())) {
        document.querySelectorAll('.brand-logo').forEach(el => {
          el.setAttribute('src', content.brand.logoUrl.trim());
        });
      }
      if (typeof content.brand.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(content.brand.accentColor.trim())) {
        document.documentElement.style.setProperty('--accent', content.brand.accentColor.trim());
      }
    }

    // Apply top navigation labels/links when provided
    if (Array.isArray(content.nav) && content.nav.length > 0) {
      const tabs = document.querySelectorAll('.top-nav-pills .top-nav-tab');
      content.nav.forEach((item, idx) => {
        if (!tabs[idx] || !item || typeof item.label !== 'string') return;
        const span = tabs[idx].querySelector('span');
        if (span) span.textContent = item.label;
        if (tabs[idx].tagName === 'A' && typeof item.href === 'string' && item.href.trim()) {
          tabs[idx].setAttribute('href', item.href.trim());
        }
      });
    }
  }

  function hydrateInitialSiteContent() {
    if (window.__NOAPPMUSIC_SITE_CONTENT__ && typeof window.__NOAPPMUSIC_SITE_CONTENT__ === 'object') {
      applySiteContent(window.__NOAPPMUSIC_SITE_CONTENT__);
      return;
    }
    try {
      const raw = localStorage.getItem('noappmusic_site_content_v1');
      if (raw) applySiteContent(JSON.parse(raw));
    } catch {
      // Ignore malformed cache
    }
  }

  async function loadSiteContent() {
    try {
      const res = await fetch('/api/site-content/default', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const content = data && data.content;
      if (!content || typeof content !== 'object') return;
      const prevJson = JSON.stringify(runtime.siteContent || null);
      const nextJson = JSON.stringify(content);
      applySiteContent(content);
      if (prevJson !== nextJson && currentRoute().view === 'home') {
        renderHomeView();
      }
    } catch {
      // Fall back silently to hydrated/cached content when offline or unconfigured
    }
  }

  // =========================================================================
  // Initial Boot
  // =========================================================================
  hydrateInitialSiteContent();
  updateNotifUI();
  updateThemeUI();
  updateOfflineStatusUI();
  loadTrackById(runtime.currentTrackId, { autoplay: false });
  updatePlayerUI();
  renderLibrary();
  renderMainView();
  updateHistoryButtons();
  restoreSavedLocalTracks();
  probeLocalServer();
  loadSiteContent();
  registerServiceWorker();
})();
