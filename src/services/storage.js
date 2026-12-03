// The extension's saved state, in youtube.com's localStorage (shared across tabs). Every value is a number.

(() => {
  'use strict';

  const LAST_BELL_OPEN_TIME_KEY = 'yt-hln:lastOpenedAt'; // milliseconds since epoch
  const BELL_COUNT_KEY = 'yt-hln:count'; // the last bell number the extension showed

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

  function getLocalStorageEntryByKey(key) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? null : Number(value);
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

  window.hideLikeNotifications.storage = { getLastBellOpenTime, saveLastBellOpenTime, getBellCount, saveBellCount };
})();
