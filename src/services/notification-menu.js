// The "Hide all like notifications" option in the ⋮ menu of each like notification (issue #6, D-039).
//
// The field names below come from YouTube's own responses, as seen in HAR captures of youtube.com:
//   - notificationRenderer.contextualMenu.menuRenderer.items: the entries of a notification's ⋮ menu.
//   - The "Hide this notification" entry is a menuServiceItemRenderer whose serviceEndpoint posts to
//     record_interactions, with an opaque serializedInteractionsRequest token and a hideEnclosingAction
//     that removes the clicked notification from the list.
// Our option is a copy of that entry with our own text and token. YouTube draws it like its own entries, and
// on click posts our token to record_interactions, where fetch-interceptor.js recognises it.
// If the menu isn't in exactly this shape, the option is simply not added (the maintainer's requirement).

(() => {
  'use strict';

  const RECORD_INTERACTIONS_PATH = '/youtubei/v1/notification/record_interactions';
  const HIDE_ALL_LIKES_MARKER = 'yt-hln:hide-all-likes';
  const HIDE_ALL_LIKES_TEXT = 'Hide all like notifications';

  const { isLikeNotification } = window.hideLikeNotifications.notificationsParser;

  function addHideAllLikesOption(responseBody) {
    let addedCount = 0;

    (function addToNode(node) {
      if (Array.isArray(node)) {
        node.forEach(addToNode);
        return;
      }
      if (!node || typeof node !== 'object') return;
      if (isLikeNotification(node)) {
        if (addOptionToMenu(node.notificationRenderer)) {
          addedCount++;
        }
        return;
      }
      Object.values(node).forEach(addToNode);
    })(responseBody);

    return addedCount;
  }

  function addOptionToMenu(notificationRenderer) {
    const menuItems = notificationRenderer.contextualMenu?.menuRenderer?.items;
    if (!Array.isArray(menuItems)) return false;

    const hideNotificationItem = menuItems.find(isHideNotificationItem);
    if (!hideNotificationItem) return false;

    menuItems.push(createHideAllLikesOption(hideNotificationItem));
    return true;
  }

  function isHideNotificationItem(menuItem) {
    const menuServiceItem = menuItem?.menuServiceItemRenderer;
    const serviceEndpoint = menuServiceItem?.serviceEndpoint;
    if (!Array.isArray(menuServiceItem?.text?.runs)) return false;
    if (serviceEndpoint?.commandMetadata?.webCommandMetadata?.apiUrl !== RECORD_INTERACTIONS_PATH) return false;

    const interactionsEndpoint = serviceEndpoint.recordNotificationInteractionsEndpoint;
    if (typeof interactionsEndpoint?.serializedInteractionsRequest !== 'string') return false;
    if (!Array.isArray(interactionsEndpoint.actions)) return false;
    return interactionsEndpoint.actions.some((x) => x?.hideEnclosingAction);
  }

  // hideEnclosingAction stays, so YouTube removes the clicked notification as feedback. Copied accessibility
  // data would make screen readers announce "Hide this notification", so it goes; the visible text is read instead.
  function createHideAllLikesOption(hideNotificationItem) {
    const hideAllLikesOption = structuredClone(hideNotificationItem);
    const menuServiceItem = hideAllLikesOption.menuServiceItemRenderer;
    delete menuServiceItem.accessibility;
    menuServiceItem.text.runs = [{ text: HIDE_ALL_LIKES_TEXT }];
    menuServiceItem.serviceEndpoint.recordNotificationInteractionsEndpoint.serializedInteractionsRequest =
      HIDE_ALL_LIKES_MARKER;
    return hideAllLikesOption;
  }

  async function isHideAllLikesClick(url, input, init) {
    if (!url.includes(RECORD_INTERACTIONS_PATH)) return false;
    const requestBody = await readRequestBody(input, init);
    return requestBody.includes(HIDE_ALL_LIKES_MARKER);
  }

  // Reads a copy, so YouTube's own Request body stays unread for its real fetch.
  async function readRequestBody(input, init) {
    if (typeof init?.body === 'string') return init.body;
    if (input instanceof Request) return input.clone().text();
    return '';
  }

  window.hideLikeNotifications.notificationMenu = { addHideAllLikesOption, isHideAllLikesClick };
})();
