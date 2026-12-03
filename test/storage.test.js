// The README documents every localStorage key, and a broken localStorage must never break YouTube.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalStorage, loadExtension } from './helpers/load-extension.js';

const LAST_BELL_OPEN_TIME_KEY = 'yt-hln:lastOpenedAt';
const BELL_COUNT_KEY = 'yt-hln:count';
const HIDE_LIKES_KEY = 'yt-hln:hideLikes';
const STORAGE_FILES = ['services/logger.js', 'services/storage.js'];

let consoleError;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function loadStorage(localStorage = createLocalStorage()) {
  const { page } = loadExtension({ files: STORAGE_FILES, localStorage });
  return { storage: page.hideLikeNotifications.storage, localStorage };
}

function createBrokenLocalStorage() {
  return {
    getItem: () => {
      throw new Error('localStorage is disabled');
    },
    setItem: () => {
      throw new Error('quota exceeded');
    },
  };
}

describe('reading saved values', () => {
  it('returns null for both values when nothing is saved', () => {
    const { storage } = loadStorage();

    expect(storage.getLastBellOpenTime()).toBeNull();
    expect(storage.getBellCount()).toBeNull();
  });

  it('returns the saved values as numbers', () => {
    const localStorage = createLocalStorage({ [LAST_BELL_OPEN_TIME_KEY]: '1764633600000', [BELL_COUNT_KEY]: '3' });
    const { storage } = loadStorage(localStorage);

    expect(storage.getLastBellOpenTime()).toBe(1764633600000);
    expect(storage.getBellCount()).toBe(3);
  });

  it('returns 0 for a saved count of zero, not null', () => {
    const { storage } = loadStorage(createLocalStorage({ [BELL_COUNT_KEY]: '0' }));

    expect(storage.getBellCount()).toBe(0);
  });
});

describe('saving values', () => {
  it('writes the last bell open time to yt-hln:lastOpenedAt as a string', () => {
    const { storage, localStorage } = loadStorage();

    storage.saveLastBellOpenTime(1764633600000);

    expect(localStorage.entries.get(LAST_BELL_OPEN_TIME_KEY)).toBe('1764633600000');
  });

  it('writes the bell count to yt-hln:count as a string', () => {
    const { storage, localStorage } = loadStorage();

    storage.saveBellCount(5);

    expect(localStorage.entries.get(BELL_COUNT_KEY)).toBe('5');
  });

  it('reads back exactly what it saved', () => {
    const { storage } = loadStorage();

    storage.saveLastBellOpenTime(1764633600123);
    storage.saveBellCount(0);

    expect(storage.getLastBellOpenTime()).toBe(1764633600123);
    expect(storage.getBellCount()).toBe(0);
  });
});

describe('a broken localStorage', () => {
  it('returns null and logs a [YT-HLN] error naming the key when reading fails', () => {
    const { storage } = loadStorage(createBrokenLocalStorage());

    expect(storage.getLastBellOpenTime()).toBeNull();
    expect(storage.getBellCount()).toBeNull();
    expect(consoleError).toHaveBeenCalledTimes(2);
    expect(consoleError.mock.calls[0][0]).toBe('[YT-HLN]');
    expect(consoleError.mock.calls[0][1]).toContain(LAST_BELL_OPEN_TIME_KEY);
    expect(consoleError.mock.calls[1][1]).toContain(BELL_COUNT_KEY);
  });

  it('does not throw and logs a [YT-HLN] error naming the key when writing fails', () => {
    const { storage } = loadStorage(createBrokenLocalStorage());

    expect(() => storage.saveLastBellOpenTime(1764633600000)).not.toThrow();
    expect(() => storage.saveBellCount(2)).not.toThrow();
    expect(consoleError).toHaveBeenCalledTimes(2);
    expect(consoleError.mock.calls[0][0]).toBe('[YT-HLN]');
    expect(consoleError.mock.calls[0][1]).toContain(LAST_BELL_OPEN_TIME_KEY);
    expect(consoleError.mock.calls[1][1]).toContain(BELL_COUNT_KEY);
  });
});

describe('isHidingLikesOn: the popup toggle', () => {
  it('is off by default, when nothing is saved', () => {
    const { storage } = loadStorage();

    expect(storage.isHidingLikesOn()).toBe(false);
  });

  it.each([['on', true], ['off', false], ['yes', false]])('is on only when "on" is saved (saved: %s)', (
    savedSetting,
    isOn,
  ) => {
    const { storage } = loadStorage(createLocalStorage({ [HIDE_LIKES_KEY]: savedSetting }));

    expect(storage.isHidingLikesOn()).toBe(isOn);
  });

  it('counts as off, and logs, when localStorage can\'t be read', () => {
    const { storage } = loadStorage(createBrokenLocalStorage());

    expect(storage.isHidingLikesOn()).toBe(false);
    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining(HIDE_LIKES_KEY), expect.any(Error));
  });
});

describe('saveHidingLikesOn: the notification menu option', () => {
  it('saves "on" under the popup switch\'s key, so the switch shows it as on', () => {
    const { storage, localStorage } = loadStorage(createLocalStorage({ [HIDE_LIKES_KEY]: 'off' }));

    storage.saveHidingLikesOn();

    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on');
    expect(storage.isHidingLikesOn()).toBe(true);
  });

  it('does not throw, and logs, when localStorage can\'t be written', () => {
    const { storage } = loadStorage(createBrokenLocalStorage());

    expect(() => storage.saveHidingLikesOn()).not.toThrow();
    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining(HIDE_LIKES_KEY), expect.any(Error));
  });
});

describe('the README privacy promise', () => {
  it('exposes only named getters and savers, no raw key access', () => {
    const { storage } = loadStorage();

    expect(Object.keys(storage).sort()).toEqual(
      ['getBellCount', 'getLastBellOpenTime', 'isHidingLikesOn', 'saveBellCount', 'saveHidingLikesOn',
        'saveLastBellOpenTime'],
    );
  });

  it('stores nothing beyond the two keys the README documents', () => {
    const { storage, localStorage } = loadStorage();

    storage.saveLastBellOpenTime(1764633600000);
    storage.saveBellCount(4);

    expect([...localStorage.entries.keys()].sort()).toEqual([BELL_COUNT_KEY, LAST_BELL_OPEN_TIME_KEY]);
  });
});
