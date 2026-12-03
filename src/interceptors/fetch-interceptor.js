// Wraps window.fetch on youtube.com to rewrite YouTube's responses (listed in responseHandlers)
// before the page reads them, and answers the "Hide all like notifications" menu click itself.
// If anything fails, YouTube's original request and response are passed through untouched.

(() => {
  'use strict';

  const UNSEEN_COUNT_PATH = '/youtubei/v1/notification/get_unseen_count';
  const BROWSE_PATH = '/youtubei/v1/browse';
  const YOUTUBE_API_PATH = '/youtubei/v1/';
  // What Chrome's fetch throws when the connection drops, and what AbortSignal.timeout throws at the time limit.
  const NETWORK_FAILURE_MESSAGE = 'Failed to fetch';
  const TIMEOUT_ERROR_NAME = 'TimeoutError';

  const { containsNotifications, isBellListOpened, findUnseenCountAction, removeLikes } =
    window.hideLikeNotifications.notificationsParser;
  const { computeBellCount, markBellAsOpened, followYouTubeCount } = window.hideLikeNotifications.bellCounter;
  const { addMenuItemToLikeNotifications, isHideAllLikesClick } = window.hideLikeNotifications.notificationMenu;
  const { rememberYouTubeHeaders } = window.hideLikeNotifications.youtubeApi;
  const { isHidingLikesOn, saveHidingLikesOn } = window.hideLikeNotifications.storage;
  const { log, logWarning, logError } = window.hideLikeNotifications.logger;
  const originalFetch = window.fetch;

  const responseHandlers = [
    { path: UNSEEN_COUNT_PATH, handle: handleUnseenCountResponse },
    { path: BROWSE_PATH, handle: handleBrowseResponse }
  ];

  async function interceptFetch(input, init) {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    if (url.includes(YOUTUBE_API_PATH)) {
      rememberYouTubeHeaders(input, init);
    }
    if (await isHideAllLikesClickSafely(url, input, init)) return turnOnHidingLikes();

    const youtubeResponse = await originalFetch.call(window, input, init);
    const handler = responseHandlers.find((x) => url.includes(x.path));
    if (!handler || !youtubeResponse.ok) return youtubeResponse;

    try {
      return await handler.handle(youtubeResponse);
    } catch (error) {
      reportHandlerFailure(error);
      return youtubeResponse;
    }
  }

  async function isHideAllLikesClickSafely(url, input, init) {
    try {
      return await isHideAllLikesClick(url, input, init);
    } catch (error) {
      logError('could not read a notification menu request, passing it to YouTube unchanged:', error);
      return false;
    }
  }

  // The click is ours alone, so YouTube is never contacted; its menu only needs a successful reply.
  function turnOnHidingLikes() {
    saveHidingLikesOn();
    log('"Hide all like notifications" clicked in the notification menu: hiding likes is now on');
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  }

  // YouTube asks for the bell count again soon, so a temporary network problem fixes itself: warn, don't report.
  function reportHandlerFailure(error) {
    if (isTemporaryNetworkProblem(error)) {
      logWarning('temporary network problem, passing YouTube response through unchanged:', error);
      return;
    }
    logError('error, passing YouTube response through unchanged:', error);
  }

  function isTemporaryNetworkProblem(error) {
    if (error?.name === TIMEOUT_ERROR_NAME) return true;
    return error instanceof TypeError && error.message === NETWORK_FAILURE_MESSAGE;
  }

  async function handleUnseenCountResponse(youtubeResponse) {
    const responseBody = await youtubeResponse.clone().json();
    const unseenCountAction = findUnseenCountAction(responseBody);
    if (!unseenCountAction) {
      logError('bell count response not recognised (YouTube may have changed it), passing it through unchanged');
      return youtubeResponse;
    }

    const youtubeUnseenCount = unseenCountAction.unseenCount;
    if (!isHidingLikesOn()) {
      followYouTubeCount(youtubeUnseenCount);
      return youtubeResponse;
    }

    const bellCount = await computeBellCount(youtubeUnseenCount);
    log(`bell: YouTube says ${youtubeUnseenCount}, showing ${bellCount}`);
    unseenCountAction.unseenCount = bellCount;
    return rebuildYouTubeResponse(youtubeResponse, responseBody);
  }

  async function handleBrowseResponse(youtubeResponse) {
    const responseText = await youtubeResponse.clone().text();
    if (!containsNotifications(responseText)) return youtubeResponse;

    // Tracked even while hiding is off, so the bell number is right as soon as it's turned on.
    if (isBellListOpened(responseText)) {
      markBellAsOpened();
    }
    if (!isHidingLikesOn()) return addMenuItemToResponse(youtubeResponse, responseText);
    return removeLikesFromResponse(youtubeResponse, responseText);
  }

  function addMenuItemToResponse(youtubeResponse, responseText) {
    const responseBody = JSON.parse(responseText);
    const addedCount = addMenuItemToLikeNotifications(responseBody);
    if (addedCount === 0) return youtubeResponse;

    log(`added "Hide all like notifications" to the menu of ${addedCount} like notification(s)`);
    return rebuildYouTubeResponse(youtubeResponse, responseBody);
  }

  function removeLikesFromResponse(youtubeResponse, responseText) {
    const responseBody = JSON.parse(responseText);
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
