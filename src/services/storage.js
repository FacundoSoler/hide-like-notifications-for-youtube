// youtube.com localStorage, shared across tabs. Every value is a number.

(() => {
  'use strict';

  const STORAGE_KEYS = {
    bellOpenedAt: 'yt-hln:lastOpenedAt', // when the bell was last opened, in milliseconds since epoch
    bellCount: 'yt-hln:count', // the last bell number the extension showed
  };

  const { logError } = window.hideLikeNotifications.logger;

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

  window.hideLikeNotifications.storage = { STORAGE_KEYS, getLocalStorageEntryByKey, setLocalStorageEntry };
})();
