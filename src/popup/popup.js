// The extension's popup: whether it had to step aside in the current YouTube tab, and a Report button.

(() => {
  'use strict';

  const { buildReportUrl, formatErrorLine, getBrowserVersion } = window.hideLikeNotifications.reportLink;

  async function showPopup() {
    const extensionVersion = chrome.runtime.getManifest().version;
    const recentErrors = await getRecentErrors();

    document.getElementById('version').textContent = `Version ${extensionVersion}`;
    showStatus(recentErrors);
    document.getElementById('report').href = buildReportUrl({
      extensionVersion,
      browserVersion: getBrowserVersion(navigator.userAgent),
      recentErrors: recentErrors ?? [],
    });
  }

  // Returns null when the current tab has no bridge/error-relay.js to answer: not a YouTube page,
  // or a YouTube tab opened before the extension was installed or updated. That's expected, not an error.
  async function getRecentErrors() {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      return await chrome.tabs.sendMessage(activeTab.id, { type: 'get-recent-errors' });
    } catch {
      return null;
    }
  }

  function showStatus(recentErrors) {
    const status = document.getElementById('status');
    if (recentErrors === null) {
      status.textContent = 'Open a YouTube tab (or reload it after installing or updating) to see the status.';
      return;
    }
    if (recentErrors.length === 0) {
      status.textContent = 'No problems in this tab.';
      return;
    }

    status.textContent = `The extension stepped aside ${recentErrors.length} time(s) in this tab, `
      + 'so YouTube\'s own notifications and bell number were used.';
    const errorList = document.getElementById('errors');
    errorList.textContent = recentErrors.map(formatErrorLine).join('\n');
    errorList.hidden = false;
  }

  showPopup();
})();
