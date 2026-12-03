// Console output for the whole extension. Filter the DevTools console by "[YT-HLN]".
//
// The scripts in services/ and interceptors/ run inside YouTube's page, where Chrome doesn't allow
// import/export. manifest.json loads them in order, and each one adds its functions to the shared
// window.hideLikeNotifications object, which this first script creates.

(() => {
  'use strict';

  const DEBUG = true; // set to false to hide the step-by-step "[YT-HLN]" logs (errors always show)
  const LOG_PREFIX = '[YT-HLN]';
  // bridge/error-relay.js listens for this page event to show the error in the popup. Keep both names identical.
  const ERROR_EVENT = 'yt-hln:error';

  function log(...messageParts) {
    if (!DEBUG) return;
    console.log(LOG_PREFIX, ...messageParts);
  }

  // For temporary problems such as a slow or dropped connection: shown in the console, but not saved or reported.
  function logWarning(...messageParts) {
    console.warn(LOG_PREFIX, ...messageParts);
  }

  function logError(...messageParts) {
    console.error(LOG_PREFIX, ...messageParts);
    announceError(messageParts);
  }

  // logError runs inside the catch blocks that hand YouTube its own response, so it must never throw.
  function announceError(messageParts) {
    try {
      const errorLine = messageParts.map(describeMessagePart).join(' ');
      window.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: errorLine }));
    } catch (error) {
      console.error(LOG_PREFIX, 'could not pass the error on to the popup:', error);
    }
  }

  // Only text crosses from YouTube's page to the extension, so errors are turned into "Name: message".
  function describeMessagePart(messagePart) {
    if (messagePart instanceof Error) return `${messagePart.name}: ${messagePart.message}`;
    return String(messagePart);
  }

  window.hideLikeNotifications = { logger: { log, logWarning, logError } };
})();
