// Saves the extension's errors so the popup can count them and put them in a bug report.
// The page-side scripts can't use chrome.* APIs, so services/logger.js announces each error as a page event,
// and this script, which runs in Chrome's isolated world next to the page, saves it and tells the extension.
// Errors go to youtube.com's localStorage, so every YouTube tab shares one list and it survives a reload.

(() => {
  'use strict';

  const ERROR_EVENT = 'yt-hln:error'; // same name as in services/logger.js
  const SAVED_ERRORS_KEY = 'yt-hln:errors'; // JSON list of { time, message }, documented in the README
  const MAX_SAVED_ERRORS = 20;

  const popupRequestHandlers = {
    'get-saved-errors': getSavedErrors,
    'clear-saved-errors': clearSavedErrors,
  };

  function rememberError(event) {
    if (typeof event.detail !== 'string') return;

    const savedErrors = [...getSavedErrors(), { time: Date.now(), message: event.detail }];
    saveErrors(savedErrors.slice(-MAX_SAVED_ERRORS));
    tellBackgroundWhetherErrorsExist();
  }

  function answerPopup(message, sender, sendResponse) {
    const handlePopupRequest = popupRequestHandlers[message?.type];
    if (!handlePopupRequest) return;
    sendResponse(handlePopupRequest());
  }

  function clearSavedErrors() {
    try {
      localStorage.removeItem(SAVED_ERRORS_KEY);
    } catch (error) {
      console.error('[YT-HLN] could not clear the saved extension errors:', error);
    }
    tellBackgroundWhetherErrorsExist();
    return getSavedErrors();
  }

  function getSavedErrors() {
    try {
      return JSON.parse(localStorage.getItem(SAVED_ERRORS_KEY) ?? '[]');
    } catch (error) {
      console.error('[YT-HLN] could not read the saved extension errors:', error);
      return [];
    }
  }

  function saveErrors(savedErrors) {
    try {
      localStorage.setItem(SAVED_ERRORS_KEY, JSON.stringify(savedErrors));
    } catch (error) {
      console.error('[YT-HLN] could not save the extension error:', error);
    }
  }

  // Fails when the extension was reloaded or removed while this tab stayed open.
  async function tellBackgroundWhetherErrorsExist() {
    try {
      await chrome.runtime.sendMessage({ type: 'errors-changed', hasErrors: getSavedErrors().length > 0 });
    } catch (error) {
      console.error('[YT-HLN] could not reach the extension (reload the tab after updating it):', error);
    }
  }

  window.addEventListener(ERROR_EVENT, rememberError);
  chrome.runtime.onMessage.addListener(answerPopup);
  tellBackgroundWhetherErrorsExist();
})();
