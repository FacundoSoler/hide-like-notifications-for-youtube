// Builds the link to a pre-filled bug report on GitHub (.github/ISSUE_TEMPLATE/bug_report.yml).
// GitHub fills a form field from the URL parameter with the same name as the field's id.

(() => {
  'use strict';

  const NEW_ISSUE_URL = 'https://github.com/FacundoSoler/hide-like-notifications-for-youtube/issues/new';
  const BUG_REPORT_TEMPLATE = 'bug_report.yml';

  function buildReportUrl({ extensionVersion, browserVersion, recentErrors }) {
    const reportUrl = new URL(NEW_ISSUE_URL);
    reportUrl.searchParams.set('template', BUG_REPORT_TEMPLATE);
    reportUrl.searchParams.set('extension-version', extensionVersion);
    reportUrl.searchParams.set('browser-version', browserVersion);
    if (recentErrors.length > 0) {
      reportUrl.searchParams.set('console-lines', recentErrors.map(formatErrorLine).join('\n'));
    }
    return reportUrl.toString();
  }

  function formatErrorLine(recentError) {
    return `${new Date(recentError.time).toISOString()} [YT-HLN] ${recentError.message}`;
  }

  function getBrowserVersion(userAgent) {
    return userAgent.match(/Chrome\/([\d.]+)/)?.[1] ?? 'unknown';
  }

  window.hideLikeNotifications = { reportLink: { buildReportUrl, formatErrorLine, getBrowserVersion } };
})();
