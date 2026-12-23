/* NoAppMusic MV3 Background Service Worker */
'use strict';

let lastState = null;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;

  if (msg.type === 'STATE_UPDATE' && msg.payload) {
    lastState = msg.payload;
    chrome.storage.local.set({ noappmusic_last_state: msg.payload }).catch(() => {});
    return;
  }

  if (msg.type === 'GET_LAST_STATE') {
    if (lastState) {
      sendResponse({ ok: true, state: lastState });
      return;
    }
    chrome.storage.local.get(['noappmusic_last_state']).then(res => {
      sendResponse({ ok: true, state: res.noappmusic_last_state || null });
    });
    return true;
  }

  if (msg.type === 'OPEN_MINI_WINDOW') {
    chrome.windows.create({
      url: chrome.runtime.getURL('popup.html?mini=1'),
      type: 'popup',
      width: 340,
      height: 410,
      focused: true
    }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
    return true;
  }
});
