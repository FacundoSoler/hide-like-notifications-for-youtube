// Shows "!" on the extension's icon in a YouTube tab where the extension stepped aside because of an error.
// Messages come from bridge/error-relay.js. The badge is cleared when that tab loads a new page.

const BADGE_TEXT = '!';
const BADGE_COLOR = '#d93025';

const badgeTextByMessageType = {
  'error-logged': BADGE_TEXT,
  'page-loaded': '',
};

function updateErrorBadge(message, sender) {
  const badgeText = badgeTextByMessageType[message?.type];
  const tabId = sender.tab?.id;
  if (badgeText === undefined || tabId === undefined) return;

  chrome.action.setBadgeText({ tabId, text: badgeText });
  chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
}

chrome.runtime.onMessage.addListener(updateErrorBadge);
