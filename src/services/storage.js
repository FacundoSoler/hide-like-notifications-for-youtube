// The extension's saved state, in youtube.com's localStorage (shared across tabs).

(() => {
  'use strict';

  const LAST_BELL_OPEN_TIME_KEY = 'yt-hln:lastOpenedAt'; // milliseconds since epoch
  const BELL_COUNT_KEY = 'yt-hln:count'; // the last bell number the extension showed
  // The popup's "Hide like notifications" toggle, saved by bridge/settings-relay.js. Keep both names identical.
  const HIDE_LIKES_KEY = 'yt-hln:hideLikes'; // "on" or "off"; missing means off, the default
  const HIDE_LIKES_ON = 'on';

  const { logError } = window.hideLikeNotifications.logger;

  function getLastBellOpenTime() {
    return getLocalStorageEntryByKey(LAST_BELL_OPEN_TIME_KEY);
  }

  function saveLastBellOpenTime(lastBellOpenTime) {
    setLocalStorageEntry(LAST_BELL_OPEN_TIME_KEY, lastBellOpenTime);
  }

  function getBellCount() {
    return getLocalStorageEntryByKey(BELL_COUNT_KEY);
  }

  function saveBellCount(bellCount) {
    setLocalStorageEntry(BELL_COUNT_KEY, bellCount);
  }

  function isHidingLikesOn() {
    return readLocalStorageItem(HIDE_LIKES_KEY) === HIDE_LIKES_ON;
  }

  // Saved by the "Hide all like notifications" menu option; the popup's switch reads the same value.
  function saveHidingLikesOn() {
    setLocalStorageEntry(HIDE_LIKES_KEY, HIDE_LIKES_ON);
  }

  function getLocalStorageEntryByKey(key) {
    const value = readLocalStorageItem(key);
    return value === null ? null : Number(value);
  }

  function readLocalStorageItem(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      logError(`could not read "${key}" from localStorage:`, error);
      return null;
    }
  }

  function setLocalStorageEntry(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch (error) {
      logError(`could not write "${key}" to localStorage:`, error);
    }
  }

  window.hideLikeNotifications.storage = {
    getLastBellOpenTime, saveLastBellOpenTime, getBellCount, saveBellCount, isHidingLikesOn, saveHidingLikesOn,
  };
})();
