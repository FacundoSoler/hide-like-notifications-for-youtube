// Direct tests of services/bell-counter.js: how the bell number is worked out and what gets saved.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeYouTube } from './helpers/fake-youtube.js';

const LAST_BELL_OPEN_TIME_KEY = 'yt-hln:lastOpenedAt';
const BELL_COUNT_KEY = 'yt-hln:count';
const NOW = 1_700_000_000_000;

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function loadBellCounter(fakeYouTubeOptions) {
  const { page, localStorage, backgroundRequests } = createFakeYouTube(fakeYouTubeOptions);
  return { bellCounter: page.hideLikeNotifications.bellCounter, localStorage, backgroundRequests };
}

describe('computeBellCount when YouTube says nothing is unseen', () => {
  it('on first run starts tracking from now, returns 0 and loads nothing', async () => {
    const { bellCounter, localStorage, backgroundRequests } = loadBellCounter();

    expect(await bellCounter.computeBellCount(0)).toBe(0);
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe(String(NOW));
    expect(backgroundRequests).toHaveLength(0);
  });

  it.each([
    { storedCount: '3', expectedCount: 3 },
    { storedCount: undefined, expectedCount: 0 },
  ])('shows the saved count ($storedCount) once an open time exists', async ({ storedCount, expectedCount }) => {
    const storedEntries = { [LAST_BELL_OPEN_TIME_KEY]: '1000' };
    if (storedCount !== undefined) {
      storedEntries[BELL_COUNT_KEY] = storedCount;
    }
    const { bellCounter, localStorage, backgroundRequests } = loadBellCounter({ storedEntries });

    expect(await bellCounter.computeBellCount(0)).toBe(expectedCount);
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe('1000');
    expect(backgroundRequests).toHaveLength(0);
  });
});

describe('computeBellCount when YouTube says something is unseen', () => {
  it('counts only non-like notifications sent after the last open, and saves the count', async () => {
    const { bellCounter, localStorage } = loadBellCounter({
      storedEntries: { [LAST_BELL_OPEN_TIME_KEY]: '1000' },
      notificationPages: [[
        { sentAt: 1200, isLike: true },
        { sentAt: 900 },
        { sentAt: 1300 },
        { sentAt: 1100 },
        { sentAt: 1000 },
      ]],
    });

    expect(await bellCounter.computeBellCount(5)).toBe(2);
    expect(localStorage.getItem(BELL_COUNT_KEY)).toBe('2');
  });

  it('on first run takes the open time from YouTube\'s count when more notifications were loaded', async () => {
    const { bellCounter, localStorage } = loadBellCounter({
      notificationPages: [[
        { sentAt: 2000 },
        { sentAt: 5000, isLike: true },
        { sentAt: 3000 },
        { sentAt: 4000 },
      ]],
    });

    expect(await bellCounter.computeBellCount(2)).toBe(1);
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe('3000');
  });

  it('on first run sets the open time just before the oldest when YouTube counts them all', async () => {
    const { bellCounter, localStorage } = loadBellCounter({
      notificationPages: [[{ sentAt: 3000 }, { sentAt: 2000 }, { sentAt: 4000, isLike: true }]],
    });

    expect(await bellCounter.computeBellCount(5)).toBe(2);
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe('1999');
  });

  it('stops loading pages after one with nothing new, counting one sent at the open time as not new', async () => {
    const { bellCounter, backgroundRequests } = loadBellCounter({
      storedEntries: { [LAST_BELL_OPEN_TIME_KEY]: '1000' },
      notificationPages: [[{ sentAt: 2000 }], [{ sentAt: 1000 }, { sentAt: 500 }], [{ sentAt: 3000 }]],
    });

    expect(await bellCounter.computeBellCount(1)).toBe(1);
    expect(backgroundRequests).toHaveLength(2);
  });

  it('on first run keeps loading pages until it has more notifications than YouTube\'s count', async () => {
    const { bellCounter, localStorage, backgroundRequests } = loadBellCounter({
      notificationPages: [[{ sentAt: 4000 }, { sentAt: 3000 }], [{ sentAt: 2000 }], [{ sentAt: 1000 }]],
    });

    expect(await bellCounter.computeBellCount(2)).toBe(2);
    expect(backgroundRequests).toHaveLength(2);
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe('2000');
  });

  it('never shows more than YouTube\'s count, even when the saved open time is old (bell opened on the phone)', async () => {
    const { bellCounter, localStorage } = loadBellCounter({
      storedEntries: { [LAST_BELL_OPEN_TIME_KEY]: '1000' },
      notificationPages: [[{ sentAt: 2000 }, { sentAt: 3000 }, { sentAt: 4000 }, { sentAt: 5000, isLike: true }]],
    });

    expect(await bellCounter.computeBellCount(2)).toBe(2);
    expect(localStorage.getItem(BELL_COUNT_KEY)).toBe('2');
  });

  it('loads at most 4 pages', async () => {
    const pageWithSomethingNew = [{ sentAt: 2000 }];
    const { bellCounter, backgroundRequests } = loadBellCounter({
      storedEntries: { [LAST_BELL_OPEN_TIME_KEY]: '1000' },
      notificationPages: Array.from({ length: 6 }, () => pageWithSomethingNew),
    });

    expect(await bellCounter.computeBellCount(10)).toBe(4);
    expect(backgroundRequests).toHaveLength(4);
  });

  it('throws on an empty list and saves nothing', async () => {
    const { bellCounter, localStorage } = loadBellCounter({ notificationPages: [[]] });

    await expect(bellCounter.computeBellCount(3)).rejects.toThrow('notification list came back empty');
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBeNull();
    expect(localStorage.getItem(BELL_COUNT_KEY)).toBeNull();
  });

  it('passes a failed request\'s error on and saves nothing', async () => {
    const { bellCounter, localStorage } = loadBellCounter({
      storedEntries: { [LAST_BELL_OPEN_TIME_KEY]: '1000', [BELL_COUNT_KEY]: '7' },
      backgroundResponse: () => new Response('unauthorized', { status: 401 }),
    });

    await expect(bellCounter.computeBellCount(3)).rejects.toThrow('browse HTTP 401');
    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe('1000');
    expect(localStorage.getItem(BELL_COUNT_KEY)).toBe('7');
  });
});

describe('markBellAsOpened', () => {
  it('saves now as the open time and resets the count to 0', () => {
    const { bellCounter, localStorage } = loadBellCounter({
      storedEntries: { [LAST_BELL_OPEN_TIME_KEY]: '1000', [BELL_COUNT_KEY]: '5' },
    });

    bellCounter.markBellAsOpened();

    expect(localStorage.getItem(LAST_BELL_OPEN_TIME_KEY)).toBe(String(NOW));
    expect(localStorage.getItem(BELL_COUNT_KEY)).toBe('0');
  });
});
