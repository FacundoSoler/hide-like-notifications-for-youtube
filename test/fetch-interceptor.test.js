// Priority #1: YouTube must keep working. Every failure must hand YouTube its own response, unchanged.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalStorage, loadExtension } from './helpers/load-extension.js';
import { createFakeYouTube, readUnseenCount } from './helpers/fake-youtube.js';
import { BROWSE_URL, UNSEEN_COUNT_URL, jsonResponse, notificationsPageBody } from './helpers/youtube-responses.js';

let consoleError;
let consoleWarn;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('requests the extension does not rewrite', () => {
  it('returns YouTube\'s own response object for other URLs, called with the same arguments', async () => {
    const youtubeResponse = new Response('ok');
    const youtubeFetch = vi.fn(async () => youtubeResponse);
    const { page } = loadExtension({ youtubeFetch });
    const init = { method: 'GET' };

    const response = await page.fetch('/watch?v=abc', init);

    expect(response).toBe(youtubeResponse);
    expect(youtubeFetch).toHaveBeenCalledWith('/watch?v=abc', init);
  });

  it('works with Request and URL inputs', async () => {
    const youtubeResponse = new Response('ok');
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse });

    expect(await page.fetch(new Request('https://www.youtube.com/feed'))).toBe(youtubeResponse);
    expect(await page.fetch(new URL('https://www.youtube.com/feed'))).toBe(youtubeResponse);
  });

  it('passes YouTube\'s own network errors through as the same error', async () => {
    const networkError = new TypeError('Failed to fetch');
    const { page } = loadExtension({ youtubeFetch: async () => { throw networkError; } });

    await expect(page.fetch(UNSEEN_COUNT_URL)).rejects.toBe(networkError);
  });

  it('returns error responses (4xx/5xx) untouched', async () => {
    const youtubeResponse = new Response('nope', { status: 500 });
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse });

    expect(await page.fetch(UNSEEN_COUNT_URL)).toBe(youtubeResponse);
    expect(await page.fetch(BROWSE_URL)).toBe(youtubeResponse);
  });

  it('returns browse responses without notifications untouched', async () => {
    const youtubeResponse = jsonResponse({ contents: { videos: [] } });
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse });

    expect(await page.fetch(BROWSE_URL)).toBe(youtubeResponse);
  });
});

describe('bell count: failures hand YouTube its own number', () => {
  it('passes YouTube\'s count through and logs when the background request fails', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 3,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: () => new Response('unauthorized', { status: 401 }),
    });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(3);
    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('passing YouTube'),
      expect.any(Error));
  });

  it('gives up on a stuck background request instead of holding YouTube\'s request', async () => {
    const timeLimit = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeLimit.signal);
    const youtube = createFakeYouTube({
      unseenCount: 3,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: (init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason));
      }),
    });

    const pendingResponse = youtube.getUnseenCount();
    await vi.waitFor(() => expect(youtube.backgroundRequests).toHaveLength(1));
    timeLimit.abort(new DOMException('time limit reached', 'TimeoutError'));

    expect(await readUnseenCount(await pendingResponse)).toBe(3);
    expect(AbortSignal.timeout).toHaveBeenCalledWith(5000);
  });

  it('only warns about the time limit (a temporary problem), so it isn\'t saved or reported as an error', async () => {
    const timeLimit = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeLimit.signal);
    const youtube = createFakeYouTube({
      unseenCount: 3,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: (init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason));
      }),
    });
    const announcedErrors = [];
    youtube.page.addEventListener('yt-hln:error', (event) => announcedErrors.push(event.detail));

    const pendingResponse = youtube.getUnseenCount();
    await vi.waitFor(() => expect(youtube.backgroundRequests).toHaveLength(1));
    timeLimit.abort(new DOMException('time limit reached', 'TimeoutError'));
    await pendingResponse;

    expect(consoleWarn).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('temporary network problem'),
      expect.any(DOMException));
    expect(consoleError).not.toHaveBeenCalled();
    expect(announcedErrors).toEqual([]);
  });

  it('only warns when the connection drops during the background request', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 3,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: () => Promise.reject(new TypeError('Failed to fetch')),
    });
    const announcedErrors = [];
    youtube.page.addEventListener('yt-hln:error', (event) => announcedErrors.push(event.detail));

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(3);
    expect(consoleWarn).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('temporary network problem'),
      expect.any(TypeError));
    expect(announcedErrors).toEqual([]);
  });

  it('still reports other TypeErrors (bugs) as errors, not as network problems', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 3,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: () => Promise.reject(new TypeError('Cannot read properties of undefined')),
    });
    const announcedErrors = [];
    youtube.page.addEventListener('yt-hln:error', (event) => announcedErrors.push(event.detail));

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(3);
    expect(consoleWarn).not.toHaveBeenCalled();
    expect(announcedErrors).toEqual([expect.stringContaining('Cannot read properties of undefined')]);
  });

  it('still reports a failed HTTP status as an error', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 3,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: () => new Response('', { status: 503 }),
    });
    const announcedErrors = [];
    youtube.page.addEventListener('yt-hln:error', (event) => announcedErrors.push(event.detail));

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(3);
    expect(announcedErrors).toEqual([expect.stringContaining('browse HTTP 503')]);
  });

  it('lets later bell requests recount after a stuck one gave up', async () => {
    const timeLimit = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeLimit.signal);
    let isStuck = true;
    const youtube = createFakeYouTube({
      unseenCount: 1,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: (init) => {
        if (!isStuck) return jsonResponse(notificationsPageBody({ notifications: [{ sentAt: 5000 }] }));
        return new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
      },
    });

    const stuckResponse = youtube.getUnseenCount();
    await vi.waitFor(() => expect(youtube.backgroundRequests).toHaveLength(1));
    timeLimit.abort();
    await stuckResponse;
    isStuck = false;

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(1);
  });

  it('passes YouTube\'s count through when the list comes back empty (data changed or signed out)', async () => {
    const youtube = createFakeYouTube({ unseenCount: 2, notificationPages: [[]] });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(2);
    expect(youtube.localStorage.getItem('yt-hln:lastOpenedAt')).toBeNull();
    expect(consoleError).toHaveBeenCalled();
  });

  it('passes YouTube\'s count through when a notification has no usable send time', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 2,
      backgroundResponse: () => jsonResponse({ items: [{ notificationRenderer: { notificationId: 'not-a-time' } }] }),
    });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(2);
    expect(youtube.localStorage.getItem('yt-hln:lastOpenedAt')).toBeNull();
    expect(consoleError).toHaveBeenCalled();
  });

  it('passes a bell count response it doesn\'t recognise through, and logs it', async () => {
    const youtubeResponse = jsonResponse({ actions: [{ somethingNew: {} }] });
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse });

    expect(await page.fetch(UNSEEN_COUNT_URL)).toBe(youtubeResponse);
    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('not recognised'));
  });

  it('still answers YouTube when localStorage throws', async () => {
    const youtube = createFakeYouTube({ unseenCount: 1, notificationPages: [[{ sentAt: 5000 }]] });
    youtube.localStorage.getItem = () => { throw new DOMException('blocked', 'SecurityError'); };
    youtube.localStorage.setItem = () => { throw new DOMException('blocked', 'SecurityError'); };

    const response = await youtube.getUnseenCount();

    expect(response.status).toBe(200);
    expect(consoleError).toHaveBeenCalled();
  });

  it('leaves YouTube\'s original body readable after it falls back', async () => {
    const youtube = createFakeYouTube({ unseenCount: 4, notificationPages: [[]] });

    const response = await youtube.getUnseenCount();

    expect(response.bodyUsed).toBe(false);
    expect(await readUnseenCount(response)).toBe(4);
  });
});

describe('bell count: counting', () => {
  it('counts only non-like notifications sent after the bell was last opened', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 4,
      storedEntries: { 'yt-hln:lastOpenedAt': '3000' },
      notificationPages: [[
        { sentAt: 4000 }, { sentAt: 2000 }, { sentAt: 6000, isLike: true }, { sentAt: 5000 }, { sentAt: 1000 },
      ]],
    });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(2);
    expect(youtube.localStorage.getItem('yt-hln:count')).toBe('2');
  });

  it('on first run, treats the N newest notifications as unseen, whatever their order in the list', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 2,
      notificationPages: [[{ sentAt: 1000 }, { sentAt: 3000, isLike: true }, { sentAt: 2000 }, { sentAt: 4000 }]],
    });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(1);
    expect(youtube.localStorage.getItem('yt-hln:lastOpenedAt')).toBe('2000');
  });

  it('keeps showing the last computed number when YouTube says 0 after our own request reset it', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 0,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000', 'yt-hln:count': '2' },
    });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(2);
    expect(youtube.backgroundRequests).toHaveLength(0);
  });

  it('loads the next page only while pages still have new notifications, at most 4 pages', async () => {
    const newPage = [{ sentAt: 9000 }];
    const youtube = createFakeYouTube({
      unseenCount: 9,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      notificationPages: [newPage, newPage, newPage, newPage, newPage],
    });

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(4);
    expect(youtube.backgroundRequests).toHaveLength(4);
  });

  it('shares one recount between bell requests that arrive together', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 1,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      notificationPages: [[{ sentAt: 5000 }]],
    });

    await Promise.all([youtube.getUnseenCount(), youtube.getUnseenCount()]);

    expect(youtube.backgroundRequests).toHaveLength(1);
  });

  it('shows 0 when the bell is opened while a recount is still loading', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(10_000);
    let releasePage;
    const youtube = createFakeYouTube({
      unseenCount: 1,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      backgroundResponse: () => new Promise((resolve) => {
        releasePage = () => resolve(jsonResponse(notificationsPageBody({ notifications: [{ sentAt: 5000 }] })));
      }),
    });

    const pendingCount = youtube.getUnseenCount();
    await vi.waitFor(() => expect(releasePage).toBeDefined());
    await openBell(youtube);
    releasePage();

    expect(await readUnseenCount(await pendingCount)).toBe(0);
    expect(youtube.localStorage.getItem('yt-hln:count')).toBe('0');
    vi.useRealTimers();
  });

  it('sends background requests only to youtube.com, with YouTube\'s own captured headers', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 1,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      notificationPages: [[{ sentAt: 5000 }]],
    });

    await youtube.getUnseenCount();

    const [backgroundUrl] = youtube.youtubeFetch.mock.calls.find(([, init]) => init?.body?.includes('FEnotifications'));
    expect(backgroundUrl.startsWith('/youtubei/v1/browse')).toBe(true);
    expect(youtube.backgroundRequests[0].headers.get('authorization')).toBe('sign-in header');
  });
});

describe('notification list', () => {
  it('removes like notifications and keeps replies and the "load more" marker', async () => {
    const youtubeResponse = jsonResponse(notificationsPageBody({
      notifications: [{ sentAt: 1000 }, { sentAt: 2000, isLike: true }, { sentAt: 3000 }],
      nextPageToken: 'next',
    }));
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse });

    const response = await page.fetch(BROWSE_URL);
    const items = (await response.json()).onResponseReceivedActions[0].appendContinuationItemsAction.continuationItems;

    expect(items).toHaveLength(3);
    expect(items.some((item) => item.notificationRenderer?.icon)).toBe(false);
    expect(items.at(-1).continuationItemRenderer).toBeDefined();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
  });

  it('resets the bell count when the user opens the bell', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(50_000);
    const youtube = createFakeYouTube({ storedEntries: { 'yt-hln:lastOpenedAt': '1000', 'yt-hln:count': '3' } });

    await openBell(youtube);

    expect(youtube.localStorage.getItem('yt-hln:lastOpenedAt')).toBe('50000');
    expect(youtube.localStorage.getItem('yt-hln:count')).toBe('0');
    vi.useRealTimers();
  });

  it('passes the list through unchanged when it can\'t be parsed', async () => {
    const youtubeResponse = new Response('{"notificationRenderer": broken', { status: 200 });
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse });

    expect(await page.fetch(BROWSE_URL)).toBe(youtubeResponse);
    expect(consoleError).toHaveBeenCalled();
  });
});

describe('when "Hide all LIKES notifications" is off (the default)', () => {
  const HIDING_OFF_STATES = [
    ['nothing saved yet', null],
    ['turned off in the popup', 'off'],
  ];

  function saveHideLikesSetting(localStorage, savedSetting) {
    if (savedSetting === null) {
      localStorage.removeItem('yt-hln:hideLikes');
      return;
    }
    localStorage.setItem('yt-hln:hideLikes', savedSetting);
  }

  it.each(HIDING_OFF_STATES)('hands YouTube its own bell number with no background request (%s)', async (
    _stateName,
    savedSetting,
  ) => {
    const youtube = createFakeYouTube({ unseenCount: 4 });
    saveHideLikesSetting(youtube.localStorage, savedSetting);

    const response = await youtube.getUnseenCount();

    expect(await readUnseenCount(response)).toBe(4);
    expect(youtube.backgroundRequests).toHaveLength(0);
  });

  it('saves YouTube\'s number, so an old number of ours doesn\'t come back when hiding is turned on again', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 0,
      storedEntries: { 'yt-hln:hideLikes': 'off', 'yt-hln:lastOpenedAt': '1000', 'yt-hln:count': '3' },
    });
    await youtube.getUnseenCount();

    youtube.localStorage.setItem('yt-hln:hideLikes', 'on');

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(0);
  });

  it('goes back to YouTube\'s own number on the next request after hiding is turned off', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 2,
      storedEntries: { 'yt-hln:lastOpenedAt': '1000' },
      notificationPages: [[{ sentAt: 2000, isLike: true }, { sentAt: 3000 }]],
    });
    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(1);

    youtube.localStorage.setItem('yt-hln:hideLikes', 'off');

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(2);
  });

  it('hands YouTube its own notification list, likes included, as the same response object', async () => {
    const youtubeResponse = jsonResponse(notificationsPageBody({
      notifications: [{ sentAt: 1000 }, { sentAt: 2000, isLike: true }],
    }));
    const { page } = loadExtension({ youtubeFetch: async () => youtubeResponse, localStorage: createLocalStorage() });

    expect(await page.fetch(BROWSE_URL)).toBe(youtubeResponse);
  });

  it('still notes when the bell is opened, so the number is right once hiding is turned on', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(50_000);
    const youtube = createFakeYouTube({ storedEntries: { 'yt-hln:hideLikes': 'off' } });

    await openBell(youtube);

    expect(youtube.localStorage.getItem('yt-hln:lastOpenedAt')).toBe('50000');
    vi.useRealTimers();
  });

  it('starts hiding on the next request after it is turned on, without a reload', async () => {
    const youtube = createFakeYouTube({
      unseenCount: 2,
      storedEntries: { 'yt-hln:hideLikes': 'off', 'yt-hln:lastOpenedAt': '1000' },
      notificationPages: [[{ sentAt: 2000, isLike: true }, { sentAt: 3000 }]],
    });
    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(2);

    youtube.localStorage.setItem('yt-hln:hideLikes', 'on');

    expect(await readUnseenCount(await youtube.getUnseenCount())).toBe(1);
  });
});

async function openBell(youtube) {
  const bellList = jsonResponse(notificationsPageBody({ notifications: [{ sentAt: 2000 }], isBellOpened: true }));
  youtube.youtubeFetch.mockImplementationOnce(async () => bellList);
  await youtube.page.fetch(BROWSE_URL);
}
