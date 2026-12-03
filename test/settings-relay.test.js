// Issue #7: the popup's "Hide all LIKES notifications" toggle is saved in youtube.com's localStorage
// through bridge/settings-relay.js, so services/storage.js can read it without any Chrome permission.

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChromeApi, createLocalStorage, runScript } from './helpers/load-extension.js';

const HIDE_LIKES_KEY = 'yt-hln:hideLikes';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function loadSettingsRelay(localStorage = createLocalStorage()) {
  const chrome = createChromeApi();
  runScript('bridge/settings-relay.js', { chrome, localStorage });
  return { chrome, localStorage };
}

function askRelay(chrome, request) {
  const [response] = chrome.deliverMessage(request);
  return response;
}

describe('bridge/settings-relay.js', () => {
  it('reports hiding as off by default, when nothing is saved', () => {
    const { chrome } = loadSettingsRelay();

    expect(askRelay(chrome, { type: 'get-hide-likes' })).toBe(false);
  });

  it('saves "on" when the toggle is turned on, and answers with the saved value', () => {
    const { chrome, localStorage } = loadSettingsRelay();

    expect(askRelay(chrome, { type: 'set-hide-likes', isOn: true })).toBe(true);
    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on');
    expect(askRelay(chrome, { type: 'get-hide-likes' })).toBe(true);
  });

  it('saves "off" when the toggle is turned off', () => {
    const { chrome, localStorage } = loadSettingsRelay(createLocalStorage({ [HIDE_LIKES_KEY]: 'on' }));

    expect(askRelay(chrome, { type: 'set-hide-likes', isOn: false })).toBe(false);
    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('off');
  });

  it('uses the same key and value that services/storage.js reads', () => {
    const storageSource = readFileSync(new URL('../src/services/storage.js', import.meta.url), 'utf8');

    expect(storageSource).toContain(`'${HIDE_LIKES_KEY}'`);
    expect(storageSource).toContain('HIDE_LIKES_ON = \'on\'');
  });

  it('answers with the real saved value, and logs, when saving fails', () => {
    const brokenLocalStorage = createLocalStorage();
    brokenLocalStorage.setItem = () => { throw new Error('quota exceeded'); };
    const { chrome } = loadSettingsRelay(brokenLocalStorage);

    expect(askRelay(chrome, { type: 'set-hide-likes', isOn: true })).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('could not save'), expect.any(Error));
  });

  it('reports off, and logs, when localStorage can\'t be read', () => {
    const brokenLocalStorage = { getItem: () => { throw new Error('disabled'); } };
    const { chrome } = loadSettingsRelay(brokenLocalStorage);

    expect(askRelay(chrome, { type: 'get-hide-likes' })).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('could not read'), expect.any(Error));
  });

  it('answers only its own requests, leaving the error requests to the error relay', () => {
    const { chrome } = loadSettingsRelay();

    expect(chrome.deliverMessage({ type: 'get-saved-errors' })).toEqual([]);
  });

  it('shares the tab with the error relay: every popup request gets exactly one answer', () => {
    const chrome = createChromeApi();
    const localStorage = createLocalStorage();
    runScript('bridge/error-relay.js', { window: new EventTarget(), chrome, localStorage });
    runScript('bridge/settings-relay.js', { chrome, localStorage });

    for (const type of ['get-hide-likes', 'set-hide-likes', 'get-saved-errors', 'clear-saved-errors']) {
      expect(chrome.deliverMessage({ type, isOn: true }), type).toHaveLength(1);
    }
  });
});
