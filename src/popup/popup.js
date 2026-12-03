// The extension's popup: the "Hide all LIKES notifications" toggle, how many extension errors were saved,
// a Report button and a Clear button. The error lines themselves only appear in the bug report,
// where the user reviews them before submitting.
// The toggle is saved in chrome.storage, so it works on any tab; bridge/settings-relay.js syncs it to YouTube.

(() => {
  'use strict';

  const HIDE_LIKES_KEY = 'yt-hln:hideLikes'; // same key as in bridge/settings-relay.js

  const { buildReportUrl, getBrowserVersion } = window.hideLikeNotifications.reportLink;

  async function showPopup() {
    const extensionVersion = chrome.runtime.getManifest().version;
    const isHidingLikes = await getHideLikes();
    const savedErrors = await askYouTubeTab({ type: 'get-saved-errors' });

    document.getElementById('version').textContent = `Version ${extensionVersion}`;
    showHideLikesSetting(isHidingLikes);
    showErrorCount(savedErrors);
    document.getElementById('report').href = buildReportUrl({
      extensionVersion,
      browserVersion: getBrowserVersion(navigator.userAgent),
      recentErrors: savedErrors ?? [],
    });
  }

  // Returns null when the current tab has no bridge/ scripts to answer: not a YouTube page,
  // or a YouTube tab opened before the extension was installed or updated. That's expected, not an error.
  async function askYouTubeTab(request) {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      return await chrome.tabs.sendMessage(activeTab.id, request);
    } catch {
      return null;
    }
  }

  // Returns null when the setting can't be read, which leaves the toggle disabled.
  async function getHideLikes() {
    try {
      const savedSettings = await chrome.storage.local.get(HIDE_LIKES_KEY);
      return savedSettings[HIDE_LIKES_KEY] === true;
    } catch (error) {
      console.error('[YT-HLN] could not read the "Hide all LIKES notifications" setting:', error);
      return null;
    }
  }

  function showHideLikesSetting(isHidingLikes) {
    const toggle = document.getElementById('hide-likes');
    toggle.disabled = isHidingLikes === null;
    toggle.checked = isHidingLikes === true;
  }

  function showErrorCount(savedErrors) {
    const status = document.getElementById('status');
    const clearButton = document.getElementById('clear');
    clearButton.hidden = true;
    if (savedErrors === null) {
      status.textContent = 'Open a YouTube tab (or reload it after installing or updating) '
        + 'to check for extension errors.';
      return;
    }
    if (savedErrors.length === 0) {
      status.textContent = 'No extension errors.';
      return;
    }

    const firstErrorDate = new Date(savedErrors[0].time).toLocaleString();
    status.textContent = `Extension errors: ${savedErrors.length} since ${firstErrorDate}. `
      + 'YouTube kept working normally. Reporting them helps fix the extension.';
    clearButton.hidden = false;
  }

  async function changeHideLikes(event) {
    event.target.disabled = true;
    const isHidingLikes = await saveHideLikes(event.target.checked);
    showHideLikesSetting(isHidingLikes);
  }

  // Returns the setting as saved, so the popup shows the truth even if saving failed.
  async function saveHideLikes(isOn) {
    try {
      await chrome.storage.local.set({ [HIDE_LIKES_KEY]: isOn });
    } catch (error) {
      console.error('[YT-HLN] could not save the "Hide all LIKES notifications" setting:', error);
    }
    return getHideLikes();
  }

  async function clearErrors() {
    await askYouTubeTab({ type: 'clear-saved-errors' });
    await showPopup();
  }

  document.getElementById('hide-likes').addEventListener('change', changeHideLikes);
  document.getElementById('clear').addEventListener('click', clearErrors);
  showPopup();
})();
