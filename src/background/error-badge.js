// Shows "!" on the extension's icon while saved extension errors exist, so the user can report them.
// Messages come from bridge/error-relay.js when a YouTube page loads, an error is saved, or the errors are cleared.

const BADGE_TEXT = '!';
const BADGE_COLOR = '#d93025';

function updateErrorBadge(message) {
  if (message?.type !== 'errors-changed') return;

  chrome.action.setBadgeText({ text: message.hasErrors ? BADGE_TEXT : '' });
  chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
}

chrome.runtime.onMessage.addListener(updateErrorBadge);
