/* NoAppMusic MV3 Popup / Mini-Window Controller (v1.1.0) */
'use strict';

const APP_URLS = [
  'https://noappmusic.online/*',
  'https://www.noappmusic.online/*',
  'https://*.vercel.app/*',
  'http://127.0.0.1/*',
  'http://localhost/*'
];
const $ = id => document.getElementById(id);

let activeTabId = null;
let curState = null;

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

async function findPlayerTab() {
  const tabs = await chrome.tabs.query({ url: APP_URLS });
  if (!tabs.length) return null;
  const matching = tabs.filter(t => {
    const u = (t.url || '').toLowerCase();
    const title = (t.title || '').toLowerCase();
    return u.includes('noappmusic') || title.includes('noappmusic') || u.includes('127.0.0.1:3000') || u.includes('localhost:3000');
  });
  const pool = matching.length ? matching : tabs;
  return pool.find(t => t.audible) || pool.find(t => t.active) || pool[0];
}

function rawSend(tabId, msg) {
  return new Promise(resolve => {
    chrome.tabs.sendMessage(tabId, msg, res => {
      if (chrome.runtime.lastError) {
        return resolve({ missingReceiver: true, error: chrome.runtime.lastError.message });
      }
      if (!res || !res.ok) return resolve({ ok: false, state: null });
      resolve({ ok: true, state: res.state || null });
    });
  });
}

async function sendToTab(msg) {
  if (!activeTabId) return null;
  let result = await rawSend(activeTabId, msg);

  // Auto-inject content-bridge.js into already-open tabs (no manual refresh required!)
  if (result.missingReceiver && chrome.scripting) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: ['content-bridge.js']
      });
      await new Promise(r => setTimeout(r, 80));
      result = await rawSend(activeTabId, msg);
    } catch (e) {
      return null;
    }
  }
  return result.ok ? result.state : null;
}

function renderState(s) {
  curState = s;
  if (!s) {
    $('extDisconnected').classList.remove('hidden');
    $('extPlayerView').classList.add('hidden');
    return;
  }
  $('extDisconnected').classList.add('hidden');
  $('extPlayerView').classList.remove('hidden');

  const isLight = s.theme === 'light';
  if (isLight) document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');

  const sunIcon = $('extSunIcon');
  const moonIcon = $('extMoonIcon');
  if (sunIcon) sunIcon.classList.toggle('hidden', isLight);
  if (moonIcon) moonIcon.classList.toggle('hidden', !isLight);

  $('extTitle').textContent = s.title || 'Nothing playing';
  $('extArtist').textContent = s.artist || 'NoAppMusic Local';
  if (s.cover) $('extCover').src = s.cover;

  $('extPlayIcon').classList.toggle('hidden', !!s.isPlaying);
  $('extPauseIcon').classList.toggle('hidden', !s.isPlaying);

  $('extShuffleBtn').classList.toggle('active', !!s.shuffle);
  $('extRepeatBtn').classList.toggle('active', s.repeat && s.repeat !== 'off');
  $('extLikeBtn').classList.toggle('active', !!s.liked);
  $('extMuteBtn').classList.toggle('active', !!s.muted);

  const dur = Number(s.duration) || 0;
  const cur = Number(s.currentTime) || 0;
  const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
  $('extSeekFill').style.width = pct + '%';
  $('extCur').textContent = fmtTime(cur);
  $('extDur').textContent = fmtTime(dur);

  $('extVolRange').value = String(Math.round((s.muted ? 0 : (s.volume ?? 0.72)) * 100));
  const boostPct = Math.round((s.volumeBoost || 1) * 100);
  $('extBoostBadge').textContent = boostPct + '%';
  $('extBoostBadge').style.color = boostPct > 100 ? 'var(--accent)' : 'var(--muted)';

  document.querySelectorAll('[data-boost]').forEach(btn => {
    btn.classList.toggle('active', Math.abs(Number(btn.dataset.boost) - (s.volumeBoost || 1)) < 0.05);
  });
}

async function cmd(command, value) {
  const s = await sendToTab({ type: 'COMMAND', command, value });
  if (s) renderState(s);
}

async function refresh() {
  const tab = await findPlayerTab();
  if (!tab) {
    activeTabId = null;
    renderState(null);
    return;
  }
  activeTabId = tab.id;
  const s = await sendToTab({ type: 'GET_STATE' });
  renderState(s);
}

document.addEventListener('DOMContentLoaded', () => {
  refresh();
  setInterval(refresh, 1000);

  $('extPlayBtn').addEventListener('click', () => cmd('playPause'));
  $('extPrevBtn').addEventListener('click', () => cmd('prev'));
  $('extNextBtn').addEventListener('click', () => cmd('next'));
  $('extShuffleBtn').addEventListener('click', () => cmd('toggleShuffle'));
  $('extRepeatBtn').addEventListener('click', () => cmd('cycleRepeat'));
  $('extLikeBtn').addEventListener('click', () => cmd('toggleLike'));
  $('extMuteBtn').addEventListener('click', () => cmd('toggleMute'));
  $('extThemeBtn').addEventListener('click', () => cmd('toggleTheme'));
  const hdrThemeBtn = $('extHeaderThemeBtn');
  if (hdrThemeBtn) hdrThemeBtn.addEventListener('click', () => cmd('toggleTheme'));

  $('extPipBtn').addEventListener('click', async () => {
    const tab = await findPlayerTab();
    if (tab) {
      activeTabId = tab.id;
      await cmd('openMiniTab');
      await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
    } else {
      await chrome.tabs.create({ url: 'https://noappmusic.online/' });
    }
    window.close();
  });

  $('extVolRange').addEventListener('input', e => cmd('setVolume', Number(e.target.value) / 100));
  $('extSeek').addEventListener('click', e => {
    if (!curState || !curState.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    cmd('seek', pct * curState.duration);
  });

  document.querySelectorAll('[data-boost]').forEach(btn => {
    btn.addEventListener('click', () => cmd('setBoost', Number(btn.dataset.boost)));
  });

  $('extSettingsBtn').addEventListener('click', () => {
    $('extSettingsView').classList.toggle('hidden');
  });

  $('extFocusTabBtn').addEventListener('click', async () => {
    if (activeTabId) {
      const tab = await chrome.tabs.get(activeTabId).catch(() => null);
      if (tab) {
        await chrome.windows.update(tab.windowId, { focused: true });
        await chrome.tabs.update(activeTabId, { active: true });
      }
    }
  });

  $('extOpenAppBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://noappmusic.online/' });
  });
});
