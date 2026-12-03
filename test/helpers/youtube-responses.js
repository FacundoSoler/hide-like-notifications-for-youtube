// Small stand-ins for YouTube's /youtubei/v1/ responses, with only the fields the extension reads
// and generic text. Never paste real HAR captures here: they contain session data.

export const UNSEEN_COUNT_URL = '/youtubei/v1/notification/get_unseen_count?prettyPrint=false';
export const BROWSE_URL = '/youtubei/v1/browse?prettyPrint=false';

export function unseenCountBody(unseenCount) {
  return { actions: [{ updateNotificationsUnseenCountAction: { unseenCount } }] };
}

export const RECORD_INTERACTIONS_PATH = '/youtubei/v1/notification/record_interactions';
export const RECORD_INTERACTIONS_URL = `${RECORD_INTERACTIONS_PATH}?prettyPrint=false`;

// sentAt is in milliseconds; YouTube's notificationId is the same time in microseconds.
// hasMenu: adds the ⋮ menu YouTube sends with each notification (see notificationMenu).
export function notificationItem({ sentAt, isLike = false, hasMenu = false }) {
  const notificationId = String(sentAt * 1000);
  const notificationRenderer = { notificationId, shortMessage: { simpleText: 'Sample text' } };
  if (isLike) {
    notificationRenderer.icon = { iconType: 'LIKE' };
  }
  if (hasMenu) {
    notificationRenderer.contextualMenu = notificationMenu({ notificationId, isLike });
  }
  return { notificationRenderer };
}

// A notification's ⋮ menu: "Hide this notification", then one "Turn off" entry on likes and two on others.
export function notificationMenu({ notificationId, isLike = false }) {
  const items = [hideNotificationMenuItem(notificationId), turnOffMenuItem('Turn off sample notifications')];
  if (!isLike) {
    items.push(turnOffMenuItem('Turn off all sample notifications'));
  }
  const accessibility = { accessibilityData: { label: 'Menu' } };
  return { menuRenderer: { items, trackingParams: 'menu-tracking', accessibility } };
}

export function hideNotificationMenuItem(notificationId) {
  return {
    menuServiceItemRenderer: {
      text: { runs: [{ text: 'Hide this notification' }] },
      icon: { iconType: 'VISIBILITY_OFF' },
      serviceEndpoint: {
        clickTrackingParams: 'click-tracking',
        commandMetadata: { webCommandMetadata: { sendPost: true, apiUrl: RECORD_INTERACTIONS_PATH } },
        recordNotificationInteractionsEndpoint: {
          serializedInteractionsRequest: 'sample-interactions-token',
          actions: [{ clickTrackingParams: 'click-tracking', hideEnclosingAction: { notificationId } }],
        },
      },
      trackingParams: 'item-tracking',
      accessibility: { accessibilityData: { label: 'Hide this notification' } },
      loggingDirectives: { trackingParams: 'item-tracking', visibility: { types: '12' } },
    },
  };
}

function turnOffMenuItem(text) {
  return {
    menuServiceItemRenderer: {
      text: { runs: [{ text }] },
      icon: { iconType: 'NOTIFICATIONS_OFF' },
      serviceEndpoint: {
        clickTrackingParams: 'click-tracking',
        commandMetadata: { webCommandMetadata: { sendPost: true, apiUrl: '/youtubei/v1/notification/opt_out' } },
        notificationOptOutEndpoint: {
          optOutText: { runs: [{ text }] },
          serializedOptOut: 'sample-opt-out-token',
          serializedRecordInteractionsRequest: 'sample-interactions-token',
        },
      },
      trackingParams: 'item-tracking',
    },
  };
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
