/* NoAppMusic MV3 Content Bridge — bridge + direct DOM fallback (v1.1.0) */
(function () {
  'use strict';

  const EXT_VERSION = '1.2.0';
  if (window.__NOAPPMUSIC_EXT_BRIDGE_LOADED__) return;
  window.__NOAPPMUSIC_EXT_BRIDGE_LOADED__ = true;

  document.documentElement.dataset.noappmusicExt = EXT_VERSION;

  function announce() {
    window.postMessage(
      { source: 'noappmusic-ext', type: 'EXT_PRESENT', version: EXT_VERSION },
      '*'
    );
  }
  announce();

  window.addEventListener('message', event => {
    if (event.source !== window || !event.data) return;
    if (event.data.source === 'noappmusic-app' && event.data.type === 'PING_EXT') {
      announce();
    }
    if (event.data.source === 'noappmusic-app' && event.data.type === 'EXT_STATE') {
      try {
        chrome.runtime.sendMessage({ type: 'STATE_UPDATE', payload: event.data.payload });
      } catch (e) {}
    }
  });

  function parseTimeLabel(str) {
    if (!str) return 0;
    const parts = String(str).trim().split(':').map(Number);
    if (parts.length === 2 && parts.every(isFinite)) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && parts.every(isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  }

  // Fallback: read player state directly from DOM if cached script.js lacks __NOAPPMUSIC_BRIDGE__
  function readDomFallbackState() {
    const titleEl = document.getElementById('playerTitle');
    if (!titleEl) return null;
    const artistEl = document.getElementById('playerArtist');
    const coverEl = document.getElementById('playerCover');
    const pauseIcon = document.getElementById('pauseIcon');
    const curEl = document.getElementById('currentTimeLabel');
    const durEl = document.getElementById('durationLabel');
    const shufBtn = document.getElementById('shuffleBtn');
    const repBtn = document.getElementById('repeatBtn');
    const repOne = document.getElementById('repeatOneBadge');
    const likeBtn = document.getElementById('playerLikeBtn');
    const muteIcon = document.getElementById('volMuteIcon');
    const volFill = document.getElementById('volumeFill');
    const boostBadge = document.getElementById('boostBadge');

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const rawVol = volFill && volFill.style.width ? parseFloat(volFill.style.width) : 72;
    const rawBoost = boostBadge ? parseFloat(boostBadge.textContent) : 100;

    return {
      title: (titleEl.textContent || '').trim() || 'Nothing playing',
      artist: (artistEl && artistEl.textContent ? artistEl.textContent.trim() : '') || 'NoAppMusic Local',
      cover: (coverEl && coverEl.src) || '',
      isPlaying: !!(pauseIcon && !pauseIcon.classList.contains('hidden')),
      currentTime: parseTimeLabel(curEl ? curEl.textContent : '0:00'),
      duration: parseTimeLabel(durEl ? durEl.textContent : '0:00'),
      shuffle: !!(shufBtn && shufBtn.classList.contains('active')),
      repeat: repOne && !repOne.classList.contains('hidden')
        ? 'one'
        : (repBtn && repBtn.classList.contains('active') ? 'all' : 'off'),
      liked: !!(likeBtn && likeBtn.classList.contains('liked')),
      muted: !!(muteIcon && !muteIcon.classList.contains('hidden')),
      volume: Math.max(0, Math.min(1, (isFinite(rawVol) ? rawVol : 72) / 100)),
      volumeBoost: isFinite(rawBoost) && rawBoost >= 100 ? rawBoost / 100 : 1,
      theme: isLight ? 'light' : 'dark'
    };
  }

  function execDomFallback(command, value) {
    const clickId = id => {
      const el = document.getElementById(id);
      if (el) el.click();
    };
    if (command === 'playPause') clickId('playPauseBtn');
    else if (command === 'prev') clickId('prevBtn');
    else if (command === 'next') clickId('nextBtn');
    else if (command === 'toggleShuffle') clickId('shuffleBtn');
    else if (command === 'cycleRepeat') clickId('repeatBtn');
    else if (command === 'toggleLike') clickId('playerLikeBtn');
    else if (command === 'toggleMute') clickId('muteBtn');
    else if (command === 'toggleTheme') clickId('themeToggleBtn');
    else if (command === 'openMiniTab') clickId('fullscreenBtn');
    else if (command === 'setBoost') {
      const b = document.getElementById('boostBtn');
      if (b) b.click();
      setTimeout(() => {
        const preset = document.querySelector(`[data-boost-preset="${Number(value)}"]`);
        if (preset) preset.click();
        if (b) b.click();
      }, 40);
    } else if (command === 'seek') {
      const wrap = document.getElementById('seekBarWrap');
      const st = readDomFallbackState();
      if (wrap && st && st.duration > 0) {
        const r = wrap.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, Number(value) / st.duration));
        wrap.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + r.width * ratio, clientY: r.top + r.height / 2 }));
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      }
    } else if (command === 'setVolume') {
      const wrap = document.getElementById('volumeBarWrap');
      if (wrap) {
        const r = wrap.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, Number(value)));
        wrap.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: r.left + r.width * ratio, clientY: r.top + r.height / 2 }));
        window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      }
    }
    return readDomFallbackState();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;

    if (msg.type === 'GET_STATE' || msg.type === 'COMMAND') {
      const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      let finished = false;

      const timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        window.removeEventListener('message', onReply);
        // Seamless DOM fallback when page uses cached script.js or bridge is disabled
        const fbState = msg.type === 'COMMAND'
          ? execDomFallback(msg.command, msg.value)
          : readDomFallbackState();
        sendResponse({ ok: !!fbState, state: fbState });
      }, 280);

      function onReply(event) {
        if (event.source !== window || !event.data) return;
        if (event.data.source === 'noappmusic-app' && event.data.reqId === reqId) {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          window.removeEventListener('message', onReply);
          const s = event.data.state || readDomFallbackState();
          sendResponse({ ok: !!s, state: s });
        }
      }
      window.addEventListener('message', onReply);

      window.postMessage(
        {
          source: 'noappmusic-ext',
          type: msg.type,
          reqId,
          command: msg.command,
          value: msg.value
        },
        '*'
      );
      return true;
    }
  });
})();
