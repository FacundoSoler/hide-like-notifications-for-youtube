// The extension's popup: how many extension errors were saved, a Report button and a Clear button.
// The error lines themselves only appear in the bug report, where the user reviews them before submitting.

(() => {
  'use strict';

  const { buildReportUrl, getBrowserVersion } = window.hideLikeNotifications.reportLink;

  async function showPopup() {
    const extensionVersion = chrome.runtime.getManifest().version;
    const savedErrors = await askYouTubeTab('get-saved-errors');

    document.getElementById('version').textContent = `Version ${extensionVersion}`;
    showErrorCount(savedErrors);
    document.getElementById('report').href = buildReportUrl({
      extensionVersion,
      browserVersion: getBrowserVersion(navigator.userAgent),
      recentErrors: savedErrors ?? [],
    });
  }

  // Returns null when the current tab has no bridge/error-relay.js to answer: not a YouTube page,
  // or a YouTube tab opened before the extension was installed or updated. That's expected, not an error.
  async function askYouTubeTab(requestType) {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      return await chrome.tabs.sendMessage(activeTab.id, { type: requestType });
    } catch {
      return null;
    }
  }

  function showErrorCount(savedErrors) {
    const status = document.getElementById('status');
    const clearButton = document.getElementById('clear');
    clearButton.hidden = true;
    if (savedErrors === null) {
      status.textContent = 'Open a YouTube tab (or reload it after installing or updating) to check for extension errors.';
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

  async function clearErrors() {
    await askYouTubeTab('clear-saved-errors');
    await showPopup();
  }

  document.getElementById('clear').addEventListener('click', clearErrors);
  showPopup();
})();
