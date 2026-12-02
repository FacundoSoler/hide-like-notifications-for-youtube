// Works out the bell number: only the non-like notifications sent since the bell was last opened.
// YouTube's own count can't be split, because its response is only a number, so the counter loads
// the notification list itself and counts by time. All times are milliseconds since epoch.

(() => {
  'use strict';

  const MAX_NOTIFICATION_PAGES = 4; // pages loaded per recount (~25 notifications each)

  const { STORAGE_KEYS, getLocalStorageEntryByKey, setLocalStorageEntry } = window.hideLikeNotifications.storage;
  const { getNotificationsPage } = window.hideLikeNotifications.youtubeApi;
  const { log } = window.hideLikeNotifications.logger;
  let inflightRecount = null;

  async function computeBellCount(youtubeUnseenCount) {
    if (youtubeUnseenCount <= 0) return bellCountWithNothingUnseen();
    return recountBell(youtubeUnseenCount);
  }

  function bellCountWithNothingUnseen() {
    // Our own background request can reset YouTube's counter, so keep showing the number we last computed.
    if (getLocalStorageEntryByKey(STORAGE_KEYS.bellOpenedAt) !== null) {
      return getLocalStorageEntryByKey(STORAGE_KEYS.bellCount) ?? 0;
    }

    // First run and YouTube says everything is seen: start tracking from now.
    setLocalStorageEntry(STORAGE_KEYS.bellOpenedAt, Date.now());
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
    setLocalStorageEntry(STORAGE_KEYS.bellCount, bellCount);
    return bellCount;
  }

  async function countNewNonLikeNotifications(youtubeUnseenCount) {
    const savedBellOpenedAt = getLocalStorageEntryByKey(STORAGE_KEYS.bellOpenedAt);
    const notifications = await getRecentNotifications(youtubeUnseenCount, savedBellOpenedAt);
    const bellOpenedAt = savedBellOpenedAt ?? saveEstimatedBellOpenedAt(notifications, youtubeUnseenCount);

    const newNotifications = notifications.filter((notification) => notification.sentAt > bellOpenedAt);
    const newNonLikeCount = newNotifications.filter((notification) => !notification.isLike).length;
    log(`fetched ${notifications.length} notifications; ${newNotifications.length} new since last open; `
      + `${newNotifications.length - newNonLikeCount} are likes; showing ${newNonLikeCount}`);
    return newNonLikeCount;
  }

  async function getRecentNotifications(youtubeUnseenCount, bellOpenedAt) {
    const notifications = [];
    let nextPageToken = null;

    for (let pageIndex = 0; pageIndex < MAX_NOTIFICATION_PAGES; pageIndex++) {
      const page = await getNotificationsPage(nextPageToken);
      notifications.push(...page.notifications);
      nextPageToken = page.nextPageToken;

      if (!nextPageToken) return notifications;
      if (hasEnoughNotifications(page.notifications, notifications, youtubeUnseenCount, bellOpenedAt)) {
        return notifications;
      }
    }
    return notifications;
  }

  function hasEnoughNotifications(pageNotifications, allNotifications, youtubeUnseenCount, bellOpenedAt) {
    // First run: we only know how many are unseen, so load enough to rank them.
    if (bellOpenedAt === null) return allNotifications.length > youtubeUnseenCount;
    // A page with nothing new means later pages are very unlikely to have anything new.
    return !pageNotifications.some((notification) => notification.sentAt > bellOpenedAt);
  }

  function saveEstimatedBellOpenedAt(notifications, youtubeUnseenCount) {
    const bellOpenedAt = estimateBellOpenedAt(notifications, youtubeUnseenCount);
    setLocalStorageEntry(STORAGE_KEYS.bellOpenedAt, bellOpenedAt);
    log('first run: inferred last-opened time', new Date(bellOpenedAt).toLocaleString());
    return bellOpenedAt;
  }

  function estimateBellOpenedAt(notifications, youtubeUnseenCount) {
    // First run: the unseen notifications are the N most recently sent, where N is YouTube's count.
    const sentTimesNewestFirst = notifications
      .map((notification) => notification.sentAt)
      .sort((first, second) => second - first);
    if (youtubeUnseenCount < sentTimesNewestFirst.length) return sentTimesNewestFirst[youtubeUnseenCount];
    const oldestSentAt = sentTimesNewestFirst[sentTimesNewestFirst.length - 1] ?? 1;
    return oldestSentAt - 1;
  }

  function markBellAsOpened() {
    // Everything up to now counts as seen.
    setLocalStorageEntry(STORAGE_KEYS.bellOpenedAt, Date.now());
    setLocalStorageEntry(STORAGE_KEYS.bellCount, 0);
    log('bell opened: count reset');
  }

  window.hideLikeNotifications.bellCounter = { computeBellCount, markBellAsOpened };
})();
