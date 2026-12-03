// Passes the extension's errors from YouTube's page to the popup and the icon badge.
// The page-side scripts can't use chrome.* APIs, so services/logger.js announces each error as a page event,
// and this script, which runs in Chrome's isolated world next to the page, keeps the recent ones for the popup.

(() => {
  'use strict';

  const ERROR_EVENT = 'yt-hln:error'; // same name as in services/logger.js
  const MAX_KEPT_ERRORS = 20;

  const recentErrors = [];

  async function rememberError(event) {
    if (typeof event.detail !== 'string') return;

    recentErrors.push({ time: Date.now(), message: event.detail });
    if (recentErrors.length > MAX_KEPT_ERRORS) {
      recentErrors.shift();
    }
    await tellBackground({ type: 'error-logged' });
  }

  function answerPopup(message, sender, sendResponse) {
    if (message?.type !== 'get-recent-errors') return;
    sendResponse(recentErrors);
  }

  // Fails when the extension was reloaded or removed while this tab stayed open.
  async function tellBackground(message) {
    try {
      await chrome.runtime.sendMessage(message);
    } catch (error) {
      console.error('[YT-HLN] could not reach the extension (reload the tab after updating it):', error);
    }
  }

  window.addEventListener(ERROR_EVENT, rememberError);
  chrome.runtime.onMessage.addListener(answerPopup);
  tellBackground({ type: 'page-loaded' });
})();
