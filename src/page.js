// Runs in YouTube's own page context (manifest "world": "MAIN") so it can wrap
// window.fetch before YouTube's scripts load.
//
// 1. browse responses: removes LIKE notifications before YouTube renders the notification list.
// 2. get_unseen_count responses: replaces the bell number with the number of
//    non-LIKE notifications sent since you last opened the bell.
//
// If anything fails, YouTube's original response is passed through untouched.
//
// InnerTube is YouTube's private, undocumented API: every request to /youtubei/v1/... goes to it.
// YouTube's own website uses it for everything it shows. It isn't the public YouTube Data API,
// which needs a developer key and doesn't expose notifications. The InnerTube field names this
// file relies on come from its responses, as seen in HAR captures of youtube.com:
//   - notificationRenderer: one notification in the bell list.
//       notificationId: the time it was sent, in microseconds since epoch.
//       icon.iconType: "LIKE" on like notifications. Replies have no icon field at all.
//   - continuationItemRenderer: the "load more" marker at the end of a page of notifications.
//       Its continuationEndpoint.continuationCommand.token requests the next page.
//   - multiPageMenuNotificationSectionRenderer: only present when the user opens the bell list.
//   - updateNotificationsUnseenCountAction.unseenCount: the bell number in get_unseen_count responses.
// The list is NOT in chronological order, so notifications are compared by time, never by position.
// get_unseen_count only returns a number, and opening the bell list resets it to 0.

(() => {
  'use strict';

  const DEBUG = true; // logs "[YT-HLN] ..." lines to the DevTools console
  const LOG_PREFIX = '[YT-HLN]';
  const MAX_NOTIFICATION_PAGES = 4; // pages fetched per recount (~25 notifications each)
  const KEY_LAST_BELL_OPENED_US = 'yt-hln:lastOpenedUs';
  const KEY_BELL_COUNT = 'yt-hln:count';

  const originalFetch = window.fetch;
  let capturedYouTubeHeaders = null; // headers from YouTube's latest /youtubei/v1/ request
  let inflightRecount = null;

  const log = (...messageParts) => DEBUG && console.log(LOG_PREFIX, ...messageParts);
  const logError = (...messageParts) => console.error(LOG_PREFIX, ...messageParts);

  // youtube.com localStorage, shared across tabs.
  const store = {
    getEntryByKey(key) {
      try {
        const value = localStorage.getItem(key);
        return value === null ? null : Number(value);
      } catch (error) {
        logError(`could not read "${key}" from localStorage:`, error);
        return null;
      }
    },
    setEntry(key, value) {
      try {
        localStorage.setItem(key, String(value));
      } catch (error) {
        logError(`could not write "${key}" to localStorage:`, error);
      }
    },
  };

  // ---------- bell count (get_unseen_count) ----------

  async function handleUnseenCountResponse(youtubeResponse) {
    const responseBody = await youtubeResponse.clone().json();
    const unseenCountAction = findUnseenCountAction(responseBody);
    if (!unseenCountAction) {
      return youtubeResponse;
    }

    const youtubeUnseenCount = unseenCountAction.unseenCount;
    const bellCount = await computeBellCount(youtubeUnseenCount);
    log(`bell: YouTube says ${youtubeUnseenCount}, showing ${bellCount}`);
    unseenCountAction.unseenCount = bellCount;
    return rebuildYouTubeResponse(youtubeResponse, responseBody);
  }

  function findUnseenCountAction(responseBody) {
    const unseenCountAction = (responseBody.actions || [])
      .find((action) => action.updateNotificationsUnseenCountAction)
      ?.updateNotificationsUnseenCountAction;
    if (typeof unseenCountAction?.unseenCount !== 'number') {
      return null;
    }
    return unseenCountAction;
  }

  async function computeBellCount(youtubeUnseenCount) {
    if (youtubeUnseenCount <= 0) {
      return bellCountWithNothingUnseen();
    }
    return recountBell(youtubeUnseenCount);
  }

  function bellCountWithNothingUnseen() {
    if (store.getEntryByKey(KEY_LAST_BELL_OPENED_US) !== null) {
      // Our own background fetch can reset YouTube's counter, so keep showing the number we last computed.
      return store.getEntryByKey(KEY_BELL_COUNT) ?? 0;
    }

    // First run and YouTube says everything is seen: start tracking from now.
    store.setEntry(KEY_LAST_BELL_OPENED_US, nowInMicroseconds());
    return 0;
  }

  async function recountBell(youtubeUnseenCount) {
    // get_unseen_count can fire again while a recount is running; both share the same recount.
    if (!inflightRecount) {
      inflightRecount = countNewNonLikeNotifications(youtubeUnseenCount).finally(() => {
        inflightRecount = null;
      });
    }
    const bellCount = await inflightRecount;
    store.setEntry(KEY_BELL_COUNT, bellCount);
    return bellCount;
  }

  async function countNewNonLikeNotifications(youtubeUnseenCount) {
    const storedLastBellOpenedUs = store.getEntryByKey(KEY_LAST_BELL_OPENED_US);
    const notifications = await fetchRecentNotifications(youtubeUnseenCount, storedLastBellOpenedUs);
    const lastBellOpenedUs = storedLastBellOpenedUs ?? storeInferredLastBellOpened(notifications, youtubeUnseenCount);

    const newNotifications = notifications.filter((notification) => notification.sentTimeUs > lastBellOpenedUs);
    const newNonLikeCount = newNotifications.filter((notification) => !notification.isLike).length;
    log(`fetched ${notifications.length} notifications; ${newNotifications.length} new since last open; `
      + `${newNotifications.length - newNonLikeCount} are likes; showing ${newNonLikeCount}`);
    return newNonLikeCount;
  }

  async function fetchRecentNotifications(youtubeUnseenCount, lastBellOpenedUs) {
    const notifications = [];
    let nextPageToken = null;

    for (let pageIndex = 0; pageIndex < MAX_NOTIFICATION_PAGES; pageIndex++) {
      const requestBody = pageIndex === 0
        ? { browseId: 'FEnotifications_inbox' }
        : { continuation: nextPageToken };
      const page = collectNotifications(await fetchInnerTubeBrowse(requestBody));
      notifications.push(...page.notifications);
      nextPageToken = page.nextPageToken;

      if (!nextPageToken) {
        return notifications;
      }
      if (hasFetchedEnoughPages(page.notifications, notifications, youtubeUnseenCount, lastBellOpenedUs)) {
        return notifications;
      }
    }
    return notifications;
  }

  function hasFetchedEnoughPages(pageNotifications, allNotifications, youtubeUnseenCount, lastBellOpenedUs) {
    if (lastBellOpenedUs === null) {
      // First run: we only know how many are unseen, so fetch enough to rank them.
      return allNotifications.length > youtubeUnseenCount;
    }
    // A page with nothing new means later pages are very unlikely to have anything new.
    return !pageNotifications.some((notification) => notification.sentTimeUs > lastBellOpenedUs);
  }

  async function fetchInnerTubeBrowse(requestBody) {
    const youtubeConfig = window.ytcfg;
    const clientContext = youtubeConfig?.get?.('INNERTUBE_CONTEXT');
    if (!clientContext) {
      throw new Error('INNERTUBE_CONTEXT not available');
    }

    const response = await originalFetch.call(window, '/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildInnerTubeHeaders(youtubeConfig),
      body: JSON.stringify({ context: clientContext, ...requestBody }),
    });
    if (!response.ok) {
      throw new Error(`browse HTTP ${response.status}`);
    }
    return response.json();
  }

  function buildInnerTubeHeaders(youtubeConfig) {
    const headers = new Headers(capturedYouTubeHeaders || undefined);
    headers.delete('content-encoding');
    headers.delete('content-length');
    headers.set('content-type', 'application/json');
    setHeaderIfMissing(headers, 'x-origin', location.origin);
    setHeaderIfMissing(headers, 'x-youtube-client-name', String(youtubeConfig.get('INNERTUBE_CONTEXT_CLIENT_NAME') ?? 1));
    setHeaderIfMissing(headers, 'x-youtube-client-version', String(youtubeConfig.get('INNERTUBE_CLIENT_VERSION') ?? ''));
    setHeaderIfMissing(headers, 'x-goog-authuser', String(youtubeConfig.get('SESSION_INDEX') ?? 0));
    return headers;
  }

  function setHeaderIfMissing(headers, name, value) {
    if (headers.has(name)) {
      return;
    }
    headers.set(name, value);
  }

  function collectNotifications(responseBody) {
    const notifications = [];
    let nextPageToken = null;

    (function collectFromNode(node) {
      if (Array.isArray(node)) {
        node.forEach(collectFromNode);
        return;
      }
      if (!node || typeof node !== 'object') {
        return;
      }
      if (node.notificationRenderer) {
        notifications.push({
          sentTimeUs: Number(node.notificationRenderer.notificationId) || 0,
          isLike: isLikeNotification(node),
        });
        return;
      }
      if (node.continuationItemRenderer) {
        nextPageToken = node.continuationItemRenderer.continuationEndpoint
          ?.continuationCommand?.token || nextPageToken;
        return;
      }
      Object.values(node).forEach(collectFromNode);
    })(responseBody);

    return { notifications, nextPageToken };
  }

  function storeInferredLastBellOpened(notifications, youtubeUnseenCount) {
    const lastBellOpenedUs = inferLastBellOpened(notifications, youtubeUnseenCount);
    store.setEntry(KEY_LAST_BELL_OPENED_US, lastBellOpenedUs);
    log('first run: inferred last-opened time', new Date(lastBellOpenedUs / 1000).toLocaleString());
    return lastBellOpenedUs;
  }

  function inferLastBellOpened(notifications, youtubeUnseenCount) {
    // First run: the unseen notifications are the N most recently sent, where N is YouTube's count.
    const sentTimesNewestFirst = notifications
      .map((notification) => notification.sentTimeUs)
      .sort((first, second) => second - first);
    if (youtubeUnseenCount < sentTimesNewestFirst.length) {
      return sentTimesNewestFirst[youtubeUnseenCount];
    }
    const oldestSentTimeUs = sentTimesNewestFirst[sentTimesNewestFirst.length - 1] ?? 1;
    return oldestSentTimeUs - 1;
  }

  // ---------- notification list (browse) ----------

  async function handleBrowseResponse(youtubeResponse) {
    const responseText = await youtubeResponse.clone().text();
    if (!responseText.includes('notificationRenderer')) {
      return youtubeResponse;
    }

    const responseBody = JSON.parse(responseText);
    if (responseText.includes('multiPageMenuNotificationSectionRenderer')) {
      markBellAsOpened();
    }
    const removedCount = removeLikes(responseBody);
    log(`removed ${removedCount} like notification(s) from the list`);
    return rebuildYouTubeResponse(youtubeResponse, responseBody);
  }

  function markBellAsOpened() {
    // Everything up to now counts as seen.
    store.setEntry(KEY_LAST_BELL_OPENED_US, nowInMicroseconds());
    store.setEntry(KEY_BELL_COUNT, 0);
    log('bell opened: count reset');
  }

  function removeLikes(responseBody) {
    let removedCount = 0;

    (function removeLikesFromNode(node) {
      if (Array.isArray(node)) {
        for (let index = node.length - 1; index >= 0; index--) {
          if (isLikeNotification(node[index])) {
            node.splice(index, 1);
            removedCount++;
            continue;
          }
          removeLikesFromNode(node[index]);
        }
        return;
      }
      if (node && typeof node === 'object') {
        Object.values(node).forEach(removeLikesFromNode);
      }
    })(responseBody);

    return removedCount;
  }

  function isLikeNotification(node) {
    return node?.notificationRenderer?.icon?.iconType === 'LIKE';
  }

  // ---------- shared helpers ----------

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

  function captureYouTubeHeaders(input, init) {
    try {
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      if ([...headers.keys()].length) {
        capturedYouTubeHeaders = headers;
      }
    } catch (error) {
      // Never let this break YouTube's own request: the recount then uses the previously captured headers.
      logError('could not capture YouTube request headers:', error);
    }
  }

  function nowInMicroseconds() {
    return Date.now() * 1000;
  }

  // ---------- fetch wrapper ----------

  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    const isUnseenCountRequest = url.includes('/youtubei/v1/notification/get_unseen_count');
    const isBrowseRequest = url.includes('/youtubei/v1/browse');
    if (url.includes('/youtubei/v1/')) {
      captureYouTubeHeaders(input, init);
    }

    const youtubeResponse = await originalFetch.apply(this, arguments);
    if (!(isUnseenCountRequest || isBrowseRequest) || !youtubeResponse.ok) {
      return youtubeResponse;
    }

    try {
      if (isUnseenCountRequest) {
        return await handleUnseenCountResponse(youtubeResponse);
      }
      return await handleBrowseResponse(youtubeResponse);
    } catch (error) {
      log('error, passing YouTube response through unchanged:', error);
      return youtubeResponse;
    }
  };
})();
