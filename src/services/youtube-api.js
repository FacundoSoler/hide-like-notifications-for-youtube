// Requests to YouTube's own internal API, the one youtube.com itself calls at /youtubei/v1/...
// It's undocumented and separate from the public YouTube Data API, which can't read notifications.
// Each request reuses the headers (including the sign-in header) that YouTube's page just sent.

(() => {
  'use strict';

  const NOTIFICATIONS_INBOX_ID = 'FEnotifications_inbox';

  // Must be YouTube's real fetch: this file loads before interceptors/fetch-interceptor.js wraps it.
  const originalFetch = window.fetch;
  const { parseNotificationsPage } = window.hideLikeNotifications.notificationsParser;
  const { logError } = window.hideLikeNotifications.logger;
  let lastYouTubeHeaders = null;

  async function getNotificationsPage(nextPageToken, abortSignal) {
    const pageSelector = nextPageToken ? { continuation: nextPageToken } : { browseId: NOTIFICATIONS_INBOX_ID };
    const responseBody = await postBrowseRequest(pageSelector, abortSignal);
    return parseNotificationsPage(responseBody);
  }

  async function postBrowseRequest(requestBody, abortSignal) {
    // ytcfg is the configuration object YouTube's page keeps; INNERTUBE_* are its key names.
    const youtubeConfig = window.ytcfg;
    const clientContext = youtubeConfig?.get?.('INNERTUBE_CONTEXT');
    if (!clientContext) {
      throw new Error('YouTube client context not available');
    }

    const response = await originalFetch.call(window, '/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildRequestHeaders(),
      body: JSON.stringify({ context: clientContext, ...requestBody }),
      signal: abortSignal,
    });
    if (!response.ok) {
      throw new Error(`browse HTTP ${response.status}`);
    }
    return response.json();
  }

  function buildRequestHeaders() {
    const headers = new Headers(lastYouTubeHeaders || undefined);
    headers.delete('content-encoding');
    headers.delete('content-length');
    headers.set('content-type', 'application/json');
    return headers;
  }

  function rememberYouTubeHeaders(input, init) {
    try {
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      if ([...headers.keys()].length) {
        lastYouTubeHeaders = headers;
      }
    } catch (error) {
      // Never let this break YouTube's own request: later requests reuse the previous headers.
      logError('could not capture YouTube request headers:', error);
    }
  }

  window.hideLikeNotifications.youtubeApi = { getNotificationsPage, rememberYouTubeHeaders };
})();
