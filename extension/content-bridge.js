/* NoAppMusic MV3 Content Bridge — runs on noappmusic.online & localhost */
(function () {
  'use strict';

  const EXT_VERSION = '1.0.0';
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

  // Receive commands from popup / background and execute via page bridge
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;

    if (msg.type === 'GET_STATE' || msg.type === 'COMMAND') {
      const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const timer = setTimeout(() => {
        window.removeEventListener('message', onReply);
        sendResponse({ ok: false, error: 'timeout' });
      }, 1500);

      function onReply(event) {
        if (event.source !== window || !event.data) return;
        if (event.data.source === 'noappmusic-app' && event.data.reqId === reqId) {
          clearTimeout(timer);
          window.removeEventListener('message', onReply);
          sendResponse({ ok: true, state: event.data.state || null });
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
