// Copies the popup's "Hide like notifications" toggle from chrome.storage into youtube.com's localStorage.
// The popup saves it in chrome.storage, so it works on any tab. The page scripts can't use chrome.*,
// so services/storage.js reads this copy instead. This script runs in Chrome's isolated world,
// which shares the page's localStorage: it copies the value when a YouTube page loads and whenever it changes.

(() => {
  'use strict';

  const HIDE_LIKES_KEY = 'yt-hln:hideLikes'; // same key as in services/storage.js and popup/popup.js
  const HIDE_LIKES_ON = 'on';
  const HIDE_LIKES_OFF = 'off';

  async function copySavedSetting() {
    try {
      const savedSettings = await chrome.storage.local.get(HIDE_LIKES_KEY);
      copyToPage(savedSettings[HIDE_LIKES_KEY] === true);
    } catch (error) {
      console.error('[YT-HLN] could not read the "Hide like notifications" setting:', error);
    }
  }

  function copyChangedSetting(changes, storageArea) {
    if (storageArea !== 'local' || !(HIDE_LIKES_KEY in changes)) return;
    copyToPage(changes[HIDE_LIKES_KEY].newValue === true);
  }

  function copyToPage(isOn) {
    try {
      localStorage.setItem(HIDE_LIKES_KEY, isOn ? HIDE_LIKES_ON : HIDE_LIKES_OFF);
    } catch (error) {
      console.error('[YT-HLN] could not save the "Hide like notifications" setting:', error);
    }
  }

  chrome.storage.onChanged.addListener(copyChangedSetting);
  copySavedSetting();
})();
