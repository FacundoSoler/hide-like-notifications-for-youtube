// Console output for the whole extension. Filter the DevTools console by "[YT-HLN]".
//
// The scripts in services/ and interceptors/ run inside YouTube's page, where Chrome doesn't allow
// import/export. manifest.json loads them in order, and each one adds its functions to the shared
// window.hideLikeNotifications object, which this first script creates.

(() => {
  'use strict';

  const DEBUG = true; // set to false to hide the step-by-step "[YT-HLN]" logs (errors always show)
  const LOG_PREFIX = '[YT-HLN]';

  function log(...messageParts) {
    if (!DEBUG) return;
    console.log(LOG_PREFIX, ...messageParts);
  }

  function logError(...messageParts) {
    console.error(LOG_PREFIX, ...messageParts);
  }

  window.hideLikeNotifications = { logger: { log, logError } };
})();
