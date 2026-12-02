// Wraps window.fetch on youtube.com to rewrite two of YouTube's responses before the page reads them:
//   1. The notification list (/youtubei/v1/browse): like notifications are removed.
//   2. The bell number (/youtubei/v1/notification/get_unseen_count): replaced with the number of
//      non-like notifications sent since the bell was last opened.
// If anything fails, YouTube's original response is passed through untouched.

(() => {
  'use strict';

  const UNSEEN_COUNT_PATH = '/youtubei/v1/notification/get_unseen_count';
  const BROWSE_PATH = '/youtubei/v1/browse';
  const YOUTUBE_API_PATH = '/youtubei/v1/';

  const { containsNotifications, isBellListOpened, findUnseenCountAction, removeLikes } =
    window.hideLikeNotifications.notificationsParser;
  const { computeBellCount, markBellAsOpened } = window.hideLikeNotifications.bellCounter;
  const { rememberYouTubeHeaders } = window.hideLikeNotifications.youtubeApi;
  const { log } = window.hideLikeNotifications.logger;
  const originalFetch = window.fetch;

  const responseHandlers = [ // Design Pattern : Dispatch Table / Lookup Table Strategy
    { path: UNSEEN_COUNT_PATH, handle: handleUnseenCountResponse },
    { path: BROWSE_PATH, handle: handleBrowseResponse}
  ]

  async function interceptFetch(input, init) { // Design pattern : Decorator / Middleware
    const url = typeof input === 'string' ? input : input?.url || String(input);
    if (url.includes(YOUTUBE_API_PATH)) {
      rememberYouTubeHeaders(input, init);
    }

    const youtubeResponse = await originalFetch.call(window, input, init);
    const handler = responseHandlers.find((x) => url.includes(x.path));
    if (!handler || !youtubeResponse.ok) return youtubeResponse;

    try {
      return await handler.handle(youtubeResponse);
    } catch (error) {
      log('error, passing YouTube response through unchanged:', error);
      return youtubeResponse;
    }
  }

  async function handleUnseenCountResponse(youtubeResponse) {
    const responseBody = await youtubeResponse.clone().json();
    const unseenCountAction = findUnseenCountAction(responseBody);
    if (!unseenCountAction) return youtubeResponse;

    const youtubeUnseenCount = unseenCountAction.unseenCount;
    const bellCount = await computeBellCount(youtubeUnseenCount);
    log(`bell: YouTube says ${youtubeUnseenCount}, showing ${bellCount}`);
    unseenCountAction.unseenCount = bellCount;
    return rebuildYouTubeResponse(youtubeResponse, responseBody);
  }

  async function handleBrowseResponse(youtubeResponse) {
    const responseText = await youtubeResponse.clone().text();
    if (!containsNotifications(responseText)) return youtubeResponse;

    const responseBody = JSON.parse(responseText);
    if (isBellListOpened(responseText)) {
      markBellAsOpened();
    }
    const removedCount = removeLikes(responseBody);
    log(`removed ${removedCount} like notification(s) from the list`);
    return rebuildYouTubeResponse(youtubeResponse, responseBody);
  }

  function rebuildYouTubeResponse(youtubeResponse, modifiedBody) {
    const headers = new Headers(youtubeResponse.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    return new Response(JSON.stringify(modifiedBody), {
      status: youtubeResponse.status,
      statusText: youtubeResponse.statusText,
      headers,
    });
  }

  window.fetch = interceptFetch;
})();
