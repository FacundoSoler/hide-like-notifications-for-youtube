// Reads and edits YouTube's notification data.
//
// The field names below come from YouTube's own responses, as seen in HAR captures of youtube.com:
//   - notificationRenderer: one notification in the bell list.
//       notificationId: the time it was sent, in microseconds since epoch.
//       icon.iconType: "LIKE" on like notifications. Replies have no icon field at all.
//   - continuationItemRenderer: the "load more" marker at the end of a page of notifications.
//       Its continuationEndpoint.continuationCommand.token requests the next page.
//   - multiPageMenuNotificationSectionRenderer: only present when the user opens the bell list.
//   - updateNotificationsUnseenCountAction.unseenCount: the bell number YouTube wants to show.
// The list is NOT in chronological order, so notifications are compared by time, never by position.

(() => {
  'use strict';

  function containsNotifications(responseText) {
    return responseText.includes('notificationRenderer');
  }

  function isBellListOpened(responseText) {
    return responseText.includes('multiPageMenuNotificationSectionRenderer');
  }

  function findUnseenCountAction(responseBody) {
    const unseenCountAction = (responseBody.actions || [])
      .find((action) => action.updateNotificationsUnseenCountAction)
      ?.updateNotificationsUnseenCountAction;
    if (typeof unseenCountAction?.unseenCount !== 'number') return null;
    return unseenCountAction;
  }

  function parseNotificationsPage(responseBody) {
    const notifications = [];
    let nextPageToken = null;

    forEachNotificationListItem(responseBody, (listItem) => {
      if (listItem.notificationRenderer) {
        notifications.push({
          sentAt: getSentAt(listItem.notificationRenderer),
          isLike: isLikeNotification(listItem),
        });
        return;
      }
      nextPageToken = listItem.continuationItemRenderer.continuationEndpoint
        ?.continuationCommand?.token || nextPageToken;
    });

    return { notifications, nextPageToken };
  }

  // Calls callback(listItem, list) for every notification and "load more" marker in a response, in order.
  // list is the array holding the item, or null. The walk doesn't go inside the items themselves.
  function forEachNotificationListItem(responseBody, callback) {
    (function visitNode(node, parentList) {
      if (Array.isArray(node)) {
        node.forEach((entry) => visitNode(entry, node));
        return;
      }
      if (!node || typeof node !== 'object') return;
      if (node.notificationRenderer || node.continuationItemRenderer) {
        callback(node, parentList);
        return;
      }
      Object.values(node).forEach((value) => visitNode(value, null));
    })(responseBody, null);
  }

  function getSentAt(notificationRenderer) {
    const sentAt = Math.floor(Number(notificationRenderer.notificationId) / 1000);
    // Without a send time the bell can't be counted; failing lets YouTube's own number through.
    if (!Number.isFinite(sentAt) || sentAt <= 0) {
      throw new Error(`notification has no usable send time (notificationId: ${notificationRenderer.notificationId})`);
    }
    return sentAt;
  }

  // Likes are collected first and removed afterwards, so no list changes while it's being walked.
  function removeLikes(responseBody) {
    const likesToRemove = [];
    forEachNotificationListItem(responseBody, (listItem, list) => {
      if (list && isLikeNotification(listItem)) {
        likesToRemove.push({ listItem, list });
      }
    });

    likesToRemove.forEach(({ listItem, list }) => list.splice(list.indexOf(listItem), 1));
    return likesToRemove.length;
  }

  function isLikeNotification(node) {
    return node?.notificationRenderer?.icon?.iconType === 'LIKE';
  }

  window.hideLikeNotifications.notificationsParser = {
    containsNotifications,
    isBellListOpened,
    findUnseenCountAction,
    parseNotificationsPage,
    forEachNotificationListItem,
    removeLikes,
    isLikeNotification,
  };
})();
