// The extension's popup: the "Hide all LIKES notifications" toggle, how many extension errors were saved,
// a Report button and a Clear button. The error lines themselves only appear in the bug report,
// where the user reviews them before submitting.

(() => {
  'use strict';

  const { buildReportUrl, getBrowserVersion } = window.hideLikeNotifications.reportLink;

  async function showPopup() {
    const extensionVersion = chrome.runtime.getManifest().version;
    const isHidingLikes = await askYouTubeTab({ type: 'get-hide-likes' });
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
        + 'to change the setting and check for extension errors.';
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
    const isHidingLikes = await askYouTubeTab({ type: 'set-hide-likes', isOn: event.target.checked });
    showHideLikesSetting(isHidingLikes);
  }

  async function clearErrors() {
    await askYouTubeTab({ type: 'clear-saved-errors' });
    await showPopup();
  }

  document.getElementById('hide-likes').addEventListener('change', changeHideLikes);
  document.getElementById('clear').addEventListener('click', clearErrors);
  showPopup();
})();
