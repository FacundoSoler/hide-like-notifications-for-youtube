// Issue #7: the popup saves its "Hide all LIKES notifications" toggle in chrome.storage, so it works on any tab.
// bridge/settings-relay.js keeps youtube.com's localStorage in sync with it, where services/storage.js reads it.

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

async function loadSettingsRelay({ savedSettings = {}, localStorage = createLocalStorage() } = {}) {
  const chrome = createChromeApi(savedSettings);
  runScript('bridge/settings-relay.js', { chrome, localStorage });
  await vi.waitFor(() => expect(chrome.storage.local.get).toHaveBeenCalled());
  return { chrome, localStorage };
}

describe('bridge/settings-relay.js', () => {
  it('syncs "off" to the page when nothing is saved (the default)', async () => {
    const { localStorage } = await loadSettingsRelay();

    await vi.waitFor(() => expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('off'));
  });

  it('syncs "on" to the page when the popup saved it before this page loaded', async () => {
    const { localStorage } = await loadSettingsRelay({ savedSettings: { [HIDE_LIKES_KEY]: true } });

    await vi.waitFor(() => expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on'));
  });

  it('syncs every change the popup saves while the page is open', async () => {
    const { chrome, localStorage } = await loadSettingsRelay();

    await chrome.storage.local.set({ [HIDE_LIKES_KEY]: true });
    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on');

    await chrome.storage.local.set({ [HIDE_LIKES_KEY]: false });
    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('off');
  });

  it('ignores changes to other saved values', async () => {
    const { chrome, localStorage } = await loadSettingsRelay({ savedSettings: { [HIDE_LIKES_KEY]: true } });
    await vi.waitFor(() => expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on'));

    await chrome.storage.local.set({ 'something-else': false });

    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on');
  });

  it('uses the same key and values as services/storage.js and the popup', () => {
    const storageSource = readFileSync(new URL('../src/services/storage.js', import.meta.url), 'utf8');
    const popupSource = readFileSync(new URL('../src/popup/popup.js', import.meta.url), 'utf8');

    expect(storageSource).toContain(`'${HIDE_LIKES_KEY}'`);
    expect(storageSource).toContain('HIDE_LIKES_ON = \'on\'');
    expect(popupSource).toContain(`'${HIDE_LIKES_KEY}'`);
  });

  it('logs, and leaves the page\'s value alone, when chrome.storage can\'t be read', async () => {
    const chrome = createChromeApi();
    chrome.storage.local.get.mockRejectedValue(new Error('Extension context invalidated.'));
    const localStorage = createLocalStorage({ [HIDE_LIKES_KEY]: 'on' });

    runScript('bridge/settings-relay.js', { chrome, localStorage });

    await vi.waitFor(() => expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('could not read'),
      expect.any(Error),
    ));
    expect(localStorage.getItem(HIDE_LIKES_KEY)).toBe('on');
  });

  it('logs when the page\'s localStorage can\'t be written', async () => {
    const brokenLocalStorage = createLocalStorage();
    brokenLocalStorage.setItem = () => { throw new Error('quota exceeded'); };

    await loadSettingsRelay({ localStorage: brokenLocalStorage });

    await vi.waitFor(() => expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('could not save'),
      expect.any(Error),
    ));
  });

  it('leaves every popup request to the error relay, which answers each one exactly once', () => {
    const chrome = createChromeApi();
    const localStorage = createLocalStorage();
    runScript('bridge/error-relay.js', { window: new EventTarget(), chrome, localStorage });
    runScript('bridge/settings-relay.js', { chrome, localStorage });

    for (const type of ['get-saved-errors', 'clear-saved-errors']) {
      expect(chrome.deliverMessage({ type }), type).toHaveLength(1);
    }
  });
});
