// A fake youtube.com server for the extension's fetch wrapper to sit in front of.
// It answers YouTube's own requests and the extension's background notification requests.

import { vi } from 'vitest';
import { HIDING_LIKES_ON, loadExtension, createLocalStorage } from './load-extension.js';
import { UNSEEN_COUNT_URL, jsonResponse, notificationsPageBody, unseenCountBody } from './youtube-responses.js';

// notificationPages: the inbox as the background requests see it, one array of notifications per page.
export function createFakeYouTube({ unseenCount = 0, notificationPages = [[]], storedEntries = {},
  backgroundResponse } = {}) {
  const backgroundRequests = [];

  const youtubeFetch = vi.fn(async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.includes('get_unseen_count')) {
      return jsonResponse(unseenCountBody(unseenCount));
    }
    if (isBackgroundRequest(init)) {
      backgroundRequests.push(init);
      return backgroundResponse ? backgroundResponse(init) : notificationsPage(init);
    }
    return new Response('{"other":true}', { status: 200 });
  });

  function notificationsPage(init) {
    const pageIndex = pageIndexFromRequest(init);
    const hasNextPage = pageIndex + 1 < notificationPages.length;
    return jsonResponse(notificationsPageBody({
      notifications: notificationPages[pageIndex],
      nextPageToken: hasNextPage ? `page-${pageIndex + 1}` : null,
    }));
  }

  const { page, localStorage, loadErrors } = loadExtension({
    youtubeFetch,
    localStorage: createLocalStorage({ ...HIDING_LIKES_ON, ...storedEntries }),
  });

  return {
    page,
    localStorage,
    loadErrors,
    youtubeFetch,
    backgroundRequests,
    getUnseenCount: () => page.fetch(UNSEEN_COUNT_URL, { headers: { authorization: 'sign-in header' } }),
  };
}

// The extension's own requests are POSTs to /browse for the notifications inbox or one of its next pages.
function isBackgroundRequest(init) {
  if (typeof init?.body !== 'string') return false;
  return init.body.includes('FEnotifications_inbox') || init.body.includes('"continuation"');
}

function pageIndexFromRequest(init) {
  const requestBody = JSON.parse(init.body);
  if (!requestBody.continuation) return 0;
  return Number(requestBody.continuation.replace('page-', ''));
}

export async function readUnseenCount(response) {
  const responseBody = await response.json();
  return responseBody.actions[0].updateNotificationsUnseenCountAction.unseenCount;
}
