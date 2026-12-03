// Keeps youtube.com's localStorage in sync with the popup's "Hide all LIKES notifications" toggle.
// The popup saves the toggle in chrome.storage, so it works on any tab. The page scripts can't use chrome.*,
// so services/storage.js reads it from youtube.com's localStorage instead. This script runs in Chrome's
// isolated world, which can use both: it syncs the value when a YouTube page loads and whenever it changes.

(() => {
  'use strict';

  const HIDE_LIKES_KEY = 'yt-hln:hideLikes'; // same key as in services/storage.js and popup/popup.js
  const HIDE_LIKES_ON = 'on';
  const HIDE_LIKES_OFF = 'off';

  async function syncHideLikesOnPageLoad() {
    try {
      const savedSettings = await chrome.storage.local.get(HIDE_LIKES_KEY);
      saveHideLikesForPage(savedSettings[HIDE_LIKES_KEY] === true);
    } catch (error) {
      console.error('[YT-HLN] could not read the "Hide all LIKES notifications" setting:', error);
    }
  }

  function syncHideLikesOnChange(changes, storageArea) {
    if (storageArea !== 'local' || !(HIDE_LIKES_KEY in changes)) return;
    saveHideLikesForPage(changes[HIDE_LIKES_KEY].newValue === true);
  }

  function saveHideLikesForPage(isOn) {
    try {
      localStorage.setItem(HIDE_LIKES_KEY, isOn ? HIDE_LIKES_ON : HIDE_LIKES_OFF);
    } catch (error) {
      console.error('[YT-HLN] could not save the "Hide all LIKES notifications" setting:', error);
    }
  }

  chrome.storage.onChanged.addListener(syncHideLikesOnChange);
  syncHideLikesOnPageLoad();
})();
