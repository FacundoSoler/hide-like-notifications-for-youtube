// Works out the bell number: only the non-like notifications sent since the bell was last opened.
// YouTube's own count can't be split, because its response is only a number, so the counter loads
// the notification list itself and counts by time. All times are milliseconds since epoch.

(() => {
  'use strict';

  const MAX_NOTIFICATION_PAGES = 4; // pages loaded per recount (~25 notifications each)
  // YouTube's own bell request waits for the recount, so a slow or stuck one must give up and let it through.
  const RECOUNT_TIME_LIMIT_MS = 5000;

  const { getLastBellOpenTime, saveLastBellOpenTime, getBellCount, saveBellCount } =
    window.hideLikeNotifications.storage;
  const { getNotificationsPage } = window.hideLikeNotifications.youtubeApi;
  const { log } = window.hideLikeNotifications.logger;
  let inflightRecount = null;

  async function computeBellCount(youtubeUnseenCount) {
    if (youtubeUnseenCount <= 0) return bellCountWithNothingUnseen();
    return recountBell(youtubeUnseenCount);
  }

  function bellCountWithNothingUnseen() {
    // Our own background request can reset YouTube's counter, so keep showing the number we last computed.
    if (getLastBellOpenTime() !== null) {
      return getBellCount() ?? 0;
    }

    // First run and YouTube says everything is seen: start tracking from now.
    saveLastBellOpenTime(Date.now());
    return 0;
  }

  async function recountBell(youtubeUnseenCount) {
    // YouTube can ask for the count again while a recount is running; both share the same recount.
    if (!inflightRecount) {
      inflightRecount = countNewNonLikeNotifications(youtubeUnseenCount).finally(() => {
        inflightRecount = null;
      });
    }
    const bellCount = await inflightRecount;
    saveBellCount(bellCount);
    return bellCount;
  }

  async function countNewNonLikeNotifications(youtubeUnseenCount) {
    const abortSignal = AbortSignal.timeout(RECOUNT_TIME_LIMIT_MS);
    const notifications = await getRecentNotifications(youtubeUnseenCount, getLastBellOpenTime(), abortSignal);
    // YouTube says something is unseen, so an empty list means its data changed or we were signed out.
    if (notifications.length === 0) {
      throw new Error('notification list came back empty');
    }

    // Read again: the bell may have been opened while the pages were loading.
    const savedLastBellOpenTime = getLastBellOpenTime();
    const lastBellOpenTime = savedLastBellOpenTime ?? rememberLastBellOpenTime(notifications, youtubeUnseenCount);

    const newNotifications = notifications.filter((notification) => notification.sentAt > lastBellOpenTime);
    const newNonLikeCount = newNotifications.filter((notification) => !notification.isLike).length;
    log(`fetched ${notifications.length} notifications; ${newNotifications.length} new since last open; `
      + `${newNotifications.length - newNonLikeCount} are likes; showing ${newNonLikeCount}`);
    // Bell opens on other devices don't reach us, so the saved open time can be old. Non-like unseen notifications
    // can never outnumber all unseen ones, so YouTube's count is a hard upper limit.
    return Math.min(newNonLikeCount, youtubeUnseenCount);
  }

  async function getRecentNotifications(youtubeUnseenCount, lastBellOpenTime, abortSignal) {
    const notifications = [];
    let nextPageToken = null;

    for (let pageIndex = 0; pageIndex < MAX_NOTIFICATION_PAGES; pageIndex++) {
      const page = await getNotificationsPage(nextPageToken, abortSignal);
      notifications.push(...page.notifications);
      nextPageToken = page.nextPageToken;

      if (!nextPageToken) return notifications;
      if (hasEnoughNotifications(page.notifications, notifications, youtubeUnseenCount, lastBellOpenTime)) {
        return notifications;
      }
    }
    return notifications;
  }

  function hasEnoughNotifications(pageNotifications, allNotifications, youtubeUnseenCount, lastBellOpenTime) {
    // First run: we only know how many are unseen, so load enough to rank them.
    if (lastBellOpenTime === null) return allNotifications.length > youtubeUnseenCount;
    // A page with nothing new means later pages are very unlikely to have anything new.
    return !pageNotifications.some((notification) => notification.sentAt > lastBellOpenTime);
  }

  function rememberLastBellOpenTime(notifications, youtubeUnseenCount) {
    const lastBellOpenTime = findLastBellOpenTime(notifications, youtubeUnseenCount);
    saveLastBellOpenTime(lastBellOpenTime);
    log('first run: last bell open time found from YouTube\'s count', new Date(lastBellOpenTime).toLocaleString());
    return lastBellOpenTime;
  }

  function findLastBellOpenTime(notifications, youtubeUnseenCount) {
    // The unseen notifications are always the N most recently sent (N = YouTube's count),
    // so the bell was last opened just before the oldest of them.
    const sentTimesNewestFirst = notifications
      .map((notification) => notification.sentAt)
      .sort((first, second) => second - first);
    if (youtubeUnseenCount < sentTimesNewestFirst.length) return sentTimesNewestFirst[youtubeUnseenCount];
    const oldestSentAt = sentTimesNewestFirst[sentTimesNewestFirst.length - 1];
    return oldestSentAt - 1;
  }

  // While hiding is off, YouTube's number is shown and we make no background request, so a 0 from YouTube is real
  // (e.g. read on the phone). Saving it keeps an old number of ours from coming back when hiding is turned on.
  function followYouTubeCount(youtubeUnseenCount) {
    saveBellCount(youtubeUnseenCount);
  }

  function markBellAsOpened() {
    // Everything up to now counts as seen.
    saveLastBellOpenTime(Date.now());
    saveBellCount(0);
    log('bell opened: count reset');
  }

  window.hideLikeNotifications.bellCounter = { computeBellCount, markBellAsOpened, followYouTubeCount };
})();
