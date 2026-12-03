// Issue #6: "Hide all like notifications" in the ⋮ menu of like notifications.
// The maintainer's requirement: if YouTube changes its data, the option is simply not added, and YouTube keeps working.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIDING_LIKES_ON, createLocalStorage, loadExtension } from './helpers/load-extension.js';
import {
  BROWSE_URL,
  RECORD_INTERACTIONS_PATH,
  RECORD_INTERACTIONS_URL,
  hideNotificationMenuItem,
  jsonResponse,
  notificationsPageBody,
} from './helpers/youtube-responses.js';

const MARKER = 'yt-hln:hide-all-likes';
const RECORD_INTERACTIONS_FULL_URL = `https://www.youtube.com${RECORD_INTERACTIONS_URL}`;
const OPTION_TEXT = 'Hide all like notifications';
const LIKE_SENT_AT = 2000;
const LIKE_NOTIFICATION_ID = String(LIKE_SENT_AT * 1000);

let consoleError;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function loadWithResponse(youtubeResponse, storedEntries = {}) {
  const youtubeFetch = vi.fn(async () => youtubeResponse);
  const { page, localStorage } = loadExtension({ youtubeFetch, localStorage: createLocalStorage(storedEntries) });
  return { page, localStorage, youtubeFetch };
}

function likeAndReplyBody({ isBellOpened = false } = {}) {
  return notificationsPageBody({
    notifications: [{ sentAt: 1000, hasMenu: true }, { sentAt: LIKE_SENT_AT, isLike: true, hasMenu: true }],
    isBellOpened,
  });
}

function listItems(responseBody) {
  return responseBody.onResponseReceivedActions[0].appendContinuationItemsAction.continuationItems;
}

function menuItems(listItem) {
  return listItem.notificationRenderer.contextualMenu.menuRenderer.items;
}

// Found by its text, so a test doesn't depend on where it sits; the position has its own tests.
function addedOption(listItem) {
  return menuItems(listItem).find((x) => x?.menuServiceItemRenderer?.text?.runs?.[0]?.text === OPTION_TEXT);
}

function expectedOption() {
  const option = hideNotificationMenuItem(LIKE_NOTIFICATION_ID);
  option.menuServiceItemRenderer.text.runs = [{ text: OPTION_TEXT }];
  delete option.menuServiceItemRenderer.accessibility;
  option.menuServiceItemRenderer.serviceEndpoint.recordNotificationInteractionsEndpoint.serializedInteractionsRequest =
    MARKER;
  return option;
}

describe('adding the option while hiding is off', () => {
  it('adds it to like notifications only, right after "Hide this notification"', async () => {
    const { page } = loadWithResponse(jsonResponse(likeAndReplyBody()));
    const youtubeLikeMenu = menuItems(listItems(likeAndReplyBody())[1]);

    const [reply, like] = listItems(await (await page.fetch(BROWSE_URL)).json());

    expect(menuItems(reply)).toEqual(menuItems(listItems(likeAndReplyBody())[0]));
    expect(menuItems(like)).toEqual([youtubeLikeMenu[0], expectedOption(), youtubeLikeMenu[1]]);
  });

  it('copies "Hide this notification" exactly, changing only the text and the token', async () => {
    const { page } = loadWithResponse(jsonResponse(likeAndReplyBody()));

    const [, like] = listItems(await (await page.fetch(BROWSE_URL)).json());
    const option = addedOption(like).menuServiceItemRenderer;

    expect(option.text).toEqual({ runs: [{ text: OPTION_TEXT }] });
    expect(option.icon).toEqual({ iconType: 'VISIBILITY_OFF' });
    expect(option.serviceEndpoint.commandMetadata.webCommandMetadata.apiUrl).toBe(RECORD_INTERACTIONS_PATH);
    expect(option.serviceEndpoint.recordNotificationInteractionsEndpoint.serializedInteractionsRequest).toBe(MARKER);
    expect(option.serviceEndpoint.recordNotificationInteractionsEndpoint.actions[0].hideEnclosingAction)
      .toEqual({ notificationId: LIKE_NOTIFICATION_ID });
    expect(menuItems(like)[0]).toEqual(hideNotificationMenuItem(LIKE_NOTIFICATION_ID));
  });

  it('leaves out the copied accessibility label, so screen readers read the option\'s own text', async () => {
    const { page } = loadWithResponse(jsonResponse(likeAndReplyBody()));

    const [, like] = listItems(await (await page.fetch(BROWSE_URL)).json());

    expect(menuItems(like)[0].menuServiceItemRenderer.accessibility).toBeDefined();
    expect(addedOption(like).menuServiceItemRenderer.accessibility).toBeUndefined();
  });

  it('keeps YouTube\'s status and content type when it adds the option', async () => {
    const { page } = loadWithResponse(jsonResponse(likeAndReplyBody()));

    const response = await page.fetch(BROWSE_URL);

    expect(await response.clone().text()).toContain(MARKER);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
  });

  it('still notes when the bell is opened, and adds the option to the bell list', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(50_000);
    const { page, localStorage } = loadWithResponse(jsonResponse(likeAndReplyBody({ isBellOpened: true })));

    const responseText = await (await page.fetch(BROWSE_URL)).text();

    expect(responseText).toContain(MARKER);
    expect(localStorage.getItem('yt-hln:lastOpenedAt')).toBe('50000');
    vi.useRealTimers();
  });

  it('hands YouTube its own response object when there are no like notifications', async () => {
    const youtubeResponse = jsonResponse(notificationsPageBody({ notifications: [{ sentAt: 1000, hasMenu: true }] }));
    const { page } = loadWithResponse(youtubeResponse);

    expect(await page.fetch(BROWSE_URL)).toBe(youtubeResponse);
  });

  it('is not added while hiding is on: likes are removed, other menus stay as YouTube sent them', async () => {
    const { page } = loadWithResponse(jsonResponse(likeAndReplyBody()), HIDING_LIKES_ON);

    const items = listItems(await (await page.fetch(BROWSE_URL)).json());

    expect(items).toHaveLength(1);
    expect(items[0].notificationRenderer.icon).toBeUndefined();
    expect(menuItems(items[0])).toEqual(menuItems(listItems(likeAndReplyBody())[0]));
  });
});

describe('when YouTube\'s menu data changes, the option is simply left out', () => {
  const hideItemEndpoint = (likeRenderer) => likeRenderer.contextualMenu.menuRenderer.items[0]
    .menuServiceItemRenderer.serviceEndpoint;

  const MALFORMED_MENUS = [
    ['no contextualMenu', (likeRenderer) => delete likeRenderer.contextualMenu],
    ['no menuRenderer', (likeRenderer) => { likeRenderer.contextualMenu = {}; }],
    ['a null menuRenderer', (likeRenderer) => { likeRenderer.contextualMenu.menuRenderer = null; }],
    ['items that are not an array', (likeRenderer) => { likeRenderer.contextualMenu.menuRenderer.items = {}; }],
    ['an empty menu', (likeRenderer) => { likeRenderer.contextualMenu.menuRenderer.items = []; }],
    ['no "Hide this notification" entry', (likeRenderer) => likeRenderer.contextualMenu.menuRenderer.items.shift()],
    ['a hide entry without its token', (likeRenderer) => {
      delete hideItemEndpoint(likeRenderer).recordNotificationInteractionsEndpoint.serializedInteractionsRequest;
    }],
    ['a hide entry whose token is not text', (likeRenderer) => {
      hideItemEndpoint(likeRenderer).recordNotificationInteractionsEndpoint.serializedInteractionsRequest = 42;
    }],
    ['a hide entry without actions', (likeRenderer) => {
      delete hideItemEndpoint(likeRenderer).recordNotificationInteractionsEndpoint.actions;
    }],
    ['a hide entry whose actions don\'t hide the notification', (likeRenderer) => {
      hideItemEndpoint(likeRenderer).recordNotificationInteractionsEndpoint.actions = [{ otherAction: {} }, null];
    }],
    ['a hide entry posting somewhere else', (likeRenderer) => {
      hideItemEndpoint(likeRenderer).commandMetadata.webCommandMetadata.apiUrl = '/youtubei/v1/notification/other';
    }],
    ['a hide entry without commandMetadata', (likeRenderer) => {
      delete hideItemEndpoint(likeRenderer).commandMetadata;
    }],
    ['a hide entry with a renamed endpoint', (likeRenderer) => {
      const serviceEndpoint = hideItemEndpoint(likeRenderer);
      serviceEndpoint.newInteractionsEndpoint = serviceEndpoint.recordNotificationInteractionsEndpoint;
      delete serviceEndpoint.recordNotificationInteractionsEndpoint;
    }],
    ['a hide entry whose text has no runs', (likeRenderer) => {
      likeRenderer.contextualMenu.menuRenderer.items[0].menuServiceItemRenderer.text = { simpleText: 'Hide' };
    }],
    ['a renamed menu entry type', (likeRenderer) => {
      const items = likeRenderer.contextualMenu.menuRenderer.items;
      items[0] = { newMenuItemRenderer: items[0].menuServiceItemRenderer };
    }],
    ['menu entries of unexpected types', (likeRenderer) => {
      likeRenderer.contextualMenu.menuRenderer.items = [null, 'text', 42, {}, []];
    }],
  ];

  it.each(MALFORMED_MENUS)('returns YouTube\'s own response object, no errors (%s)', async (_shapeName, breakMenu) => {
    const responseBody = likeAndReplyBody();
    breakMenu(listItems(responseBody)[1].notificationRenderer);
    const youtubeResponse = jsonResponse(responseBody);
    const { page } = loadWithResponse(youtubeResponse);

    expect(await page.fetch(BROWSE_URL)).toBe(youtubeResponse);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('still adds it to the like notifications whose menu has the expected shape', async () => {
    const responseBody = notificationsPageBody({
      notifications: [
        { sentAt: 1000, isLike: true, hasMenu: true },
        { sentAt: LIKE_SENT_AT, isLike: true, hasMenu: true },
      ],
    });
    delete listItems(responseBody)[0].notificationRenderer.contextualMenu;
    const { page } = loadWithResponse(jsonResponse(responseBody));

    const [brokenLike, like] = listItems(await (await page.fetch(BROWSE_URL)).json());

    expect(brokenLike.notificationRenderer.contextualMenu).toBeUndefined();
    expect(addedOption(like)).toEqual(expectedOption());
  });

  it('ignores unexpected entries next to a usable "Hide this notification" entry', async () => {
    const responseBody = likeAndReplyBody();
    menuItems(listItems(responseBody)[1]).unshift(null, { somethingNew: {} });
    const { page } = loadWithResponse(jsonResponse(responseBody));

    const [, like] = listItems(await (await page.fetch(BROWSE_URL)).json());

    expect(menuItems(like)[3]).toEqual(expectedOption());
    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe('clicking the option', () => {
  const clickBody = JSON.stringify({ context: {}, serializedRecordNotificationInteractionsRequest: [MARKER] });

  it('turns hiding on and answers itself, without contacting YouTube', async () => {
    const youtubeResponse = new Response('unused');
    const { page, localStorage, youtubeFetch } = loadWithResponse(youtubeResponse, { 'yt-hln:hideLikes': 'off' });

    const response = await page.fetch(RECORD_INTERACTIONS_URL, { method: 'POST', body: clickBody });

    expect(youtubeFetch).not.toHaveBeenCalled();
    expect(localStorage.getItem('yt-hln:hideLikes')).toBe('on');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.json()).toEqual({});
  });

  it('recognises the click when YouTube sends a Request object, and leaves its body unread', async () => {
    const { page, localStorage, youtubeFetch } = loadWithResponse(new Response('unused'));
    const request = new Request(RECORD_INTERACTIONS_FULL_URL, { method: 'POST', body: clickBody });

    const response = await page.fetch(request);

    expect(youtubeFetch).not.toHaveBeenCalled();
    expect(localStorage.getItem('yt-hln:hideLikes')).toBe('on');
    expect(response.status).toBe(200);
    expect(request.bodyUsed).toBe(false);
  });

  it('hides like notifications on the next list YouTube loads', async () => {
    const { page, youtubeFetch } = loadWithResponse(new Response('unused'));
    await page.fetch(RECORD_INTERACTIONS_URL, { method: 'POST', body: clickBody });
    youtubeFetch.mockImplementation(async () => jsonResponse(likeAndReplyBody()));

    const responseText = await (await page.fetch(BROWSE_URL)).text();

    expect(responseText).not.toContain('"LIKE"');
  });

  it('passes YouTube\'s own "Hide this notification" requests through untouched', async () => {
    const youtubeResponse = new Response('{"youtube":true}');
    const { page, localStorage, youtubeFetch } = loadWithResponse(youtubeResponse);
    const init = { method: 'POST', body: JSON.stringify({ serializedRecordNotificationInteractionsRequest: ['abc'] }) };

    expect(await page.fetch(RECORD_INTERACTIONS_URL, init)).toBe(youtubeResponse);
    expect(youtubeFetch).toHaveBeenCalledWith(RECORD_INTERACTIONS_URL, init);
    expect(localStorage.getItem('yt-hln:hideLikes')).toBeNull();
  });

  it('passes YouTube\'s own requests through untouched when they are Request objects', async () => {
    const youtubeResponse = new Response('{"youtube":true}');
    const { page, youtubeFetch } = loadWithResponse(youtubeResponse);
    const request = new Request(RECORD_INTERACTIONS_FULL_URL, { method: 'POST', body: '{}' });

    expect(await page.fetch(request)).toBe(youtubeResponse);
    expect(youtubeFetch).toHaveBeenCalledWith(request, undefined);
    expect(request.bodyUsed).toBe(false);
  });

  it('never clones or reads Request bodies on other paths', async () => {
    const youtubeResponse = new Response('{"youtube":true}');
    const { page, youtubeFetch } = loadWithResponse(youtubeResponse);
    const request = new Request(`https://www.youtube.com${BROWSE_URL}`, { method: 'POST', body: clickBody });
    request.clone = vi.fn(() => {
      throw new Error('must not be cloned');
    });

    await page.fetch(request);

    expect(request.clone).not.toHaveBeenCalled();
    expect(request.bodyUsed).toBe(false);
    expect(youtubeFetch).toHaveBeenCalledWith(request, undefined);
  });

  it('only answers itself on the record_interactions path', async () => {
    const youtubeResponse = new Response('{"youtube":true}');
    const { page, localStorage } = loadWithResponse(youtubeResponse);

    expect(await page.fetch('/youtubei/v1/other', { method: 'POST', body: clickBody })).toBe(youtubeResponse);
    expect(localStorage.getItem('yt-hln:hideLikes')).toBeNull();
  });

  it('passes the request to YouTube, and logs, when its body can\'t be read', async () => {
    const youtubeResponse = new Response('{"youtube":true}');
    const { page, localStorage, youtubeFetch } = loadWithResponse(youtubeResponse);
    const request = new Request(RECORD_INTERACTIONS_FULL_URL, { method: 'POST', body: '{}' });
    request.clone = () => {
      throw new TypeError('body already used');
    };

    expect(await page.fetch(request)).toBe(youtubeResponse);
    expect(youtubeFetch).toHaveBeenCalledWith(request, undefined);
    expect(localStorage.getItem('yt-hln:hideLikes')).toBeNull();
    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('passing it to YouTube unchanged'),
      expect.any(TypeError));
  });

  it('logs, and still answers the click without contacting YouTube, when localStorage can\'t be written', async () => {
    const youtubeFetch = vi.fn();
    const localStorage = createLocalStorage();
    localStorage.setItem = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    const { page } = loadExtension({ youtubeFetch, localStorage });

    const response = await page.fetch(RECORD_INTERACTIONS_URL, { method: 'POST', body: clickBody });

    expect(response.status).toBe(200);
    expect(youtubeFetch).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('yt-hln:hideLikes'),
      expect.any(DOMException));
  });
});
