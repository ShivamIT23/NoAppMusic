/* NoAppMusic MV3 Popup / Mini-Window Controller */
'use strict';

const APP_URLS = ['https://noappmusic.online/*', 'http://127.0.0.1/*', 'http://localhost/*'];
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
  return tabs.find(t => t.audible) || tabs.find(t => t.active) || tabs[0];
}

function sendToTab(msg) {
  return new Promise(resolve => {
    if (!activeTabId) return resolve(null);
    chrome.tabs.sendMessage(activeTabId, msg, res => {
      if (chrome.runtime.lastError || !res || !res.ok) return resolve(null);
      resolve(res.state || null);
    });
  });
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

  if (s.theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');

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
  $('extPipBtn').addEventListener('click', () => cmd('openMiniTab'));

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

  $('extPopoutBtn').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'OPEN_MINI_WINDOW' });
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
