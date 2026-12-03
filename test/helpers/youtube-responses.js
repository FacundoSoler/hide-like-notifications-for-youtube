// Small stand-ins for YouTube's /youtubei/v1/ responses, with only the fields the extension reads
// and generic text. Never paste real HAR captures here: they contain session data.

export const UNSEEN_COUNT_URL = '/youtubei/v1/notification/get_unseen_count?prettyPrint=false';
export const BROWSE_URL = '/youtubei/v1/browse?prettyPrint=false';

export function unseenCountBody(unseenCount) {
  return { actions: [{ updateNotificationsUnseenCountAction: { unseenCount } }] };
}

// sentAt is in milliseconds; YouTube's notificationId is the same time in microseconds.
export function notificationItem({ sentAt, isLike = false }) {
  const notificationRenderer = { notificationId: String(sentAt * 1000), shortMessage: { simpleText: 'Sample text' } };
  if (isLike) {
    notificationRenderer.icon = { iconType: 'LIKE' };
  }
  return { notificationRenderer };
}

export function continuationItem(token) {
  return { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token } } } };
}

// isBellOpened: YouTube wraps the list in multiPageMenuNotificationSectionRenderer only when the user opens the bell.
export function notificationsPageBody({ notifications = [], nextPageToken = null, isBellOpened = false }) {
  const items = notifications.map(notificationItem);
  if (nextPageToken) {
    items.push(continuationItem(nextPageToken));
  }
  if (isBellOpened) {
    return { actions: [{ openPopupAction: { popup: { multiPageMenuRenderer: { sections: [
      { multiPageMenuNotificationSectionRenderer: { items } },
    ] } } } }] };
  }
  return { onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: items } }] };
}

export function jsonResponse(body, { status = 200 } = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
