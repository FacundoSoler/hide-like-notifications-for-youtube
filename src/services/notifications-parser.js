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

    (function collectFromNode(node) {
      if (Array.isArray(node)) {
        node.forEach(collectFromNode);
        return;
      }
      if (!node || typeof node !== 'object') return;
      if (node.notificationRenderer) {
        notifications.push({
          sentAt: getSentAt(node.notificationRenderer),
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

  function getSentAt(notificationRenderer) {
    const sentAt = Math.floor(Number(notificationRenderer.notificationId) / 1000);
    // Without a send time the bell can't be counted; failing lets YouTube's own number through.
    if (!Number.isFinite(sentAt) || sentAt <= 0) {
      throw new Error(`notification has no usable send time (notificationId: ${notificationRenderer.notificationId})`);
    }
    return sentAt;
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

  window.hideLikeNotifications.notificationsParser = {
    containsNotifications,
    isBellListOpened,
    findUnseenCountAction,
    parseNotificationsPage,
    removeLikes,
    isLikeNotification,
  };
})();
