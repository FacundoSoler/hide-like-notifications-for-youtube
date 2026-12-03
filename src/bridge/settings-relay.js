// Reads and saves the popup's "Hide all LIKES notifications" toggle for the extension's page scripts.
// The popup can't reach youtube.com's localStorage, so it asks this script, which runs next to the page
// in Chrome's isolated world and shares the page's localStorage. services/storage.js reads the same key.

(() => {
  'use strict';

  const HIDE_LIKES_KEY = 'yt-hln:hideLikes'; // same key as in services/storage.js
  const HIDE_LIKES_ON = 'on';
  const HIDE_LIKES_OFF = 'off';

  const popupRequestHandlers = {
    'get-hide-likes': isHidingLikesOn,
    'set-hide-likes': (message) => saveHideLikes(message.isOn),
  };

  function answerPopup(message, sender, sendResponse) {
    const handlePopupRequest = popupRequestHandlers[message?.type];
    if (!handlePopupRequest) return;
    sendResponse(handlePopupRequest(message));
  }

  function isHidingLikesOn() {
    try {
      return localStorage.getItem(HIDE_LIKES_KEY) === HIDE_LIKES_ON;
    } catch (error) {
      console.error('[YT-HLN] could not read the "Hide all LIKES notifications" setting:', error);
      return false;
    }
  }

  // Returns the setting as saved, so the popup shows the truth even if saving failed.
  function saveHideLikes(isOn) {
    try {
      localStorage.setItem(HIDE_LIKES_KEY, isOn ? HIDE_LIKES_ON : HIDE_LIKES_OFF);
    } catch (error) {
      console.error('[YT-HLN] could not save the "Hide all LIKES notifications" setting:', error);
    }
    return isHidingLikesOn();
  }

  chrome.runtime.onMessage.addListener(answerPopup);
})();
