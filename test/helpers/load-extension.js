// Runs the extension's src/ files in a fake YouTube page, in the order manifest.json lists them,
// the way Chrome injects them. Each file runs on its own, so one failing file doesn't stop the next.

import { readFileSync } from 'node:fs';
import { vi } from 'vitest';

const SOURCE_FOLDER = new URL('../../src/', import.meta.url);

export const MANIFEST_FILES = readManifest().content_scripts[0].js;
// Most tests check what the extension does when hiding is on; the "off" tests store 'off' or nothing.
export const HIDING_LIKES_ON = { 'yt-hln:hideLikes': 'on' };

export function readManifest() {
  return JSON.parse(readFileSync(new URL('manifest.json', SOURCE_FOLDER), 'utf8'));
}

export function loadExtension({
  youtubeFetch,
  ytcfg = createYouTubeConfig(),
  localStorage = createLocalStorage(HIDING_LIKES_ON),
  files = MANIFEST_FILES,
} = {}) {
  const page = Object.assign(new EventTarget(), { fetch: youtubeFetch, ytcfg });
  const loadErrors = [];

  for (const file of files) {
    try {
      runScript(file, { window: page, localStorage });
    } catch (error) {
      loadErrors.push({ file, error });
    }
  }
  return { page, localStorage, loadErrors };
}

// Runs one src/ file with the given globals, e.g. runScript('popup/report-link.js', { window }).
export function runScript(file, globals) {
  const sourceCode = readFileSync(new URL(file, SOURCE_FOLDER), 'utf8');
  new Function(...Object.keys(globals), sourceCode)(...Object.values(globals));
}

// A stand-in for the chrome.* APIs the relay and background scripts use. Messages sent to listeners are recorded.
export function createChromeApi(savedSettings = {}) {
  const messageListeners = [];
  return {
    runtime: {
      sendMessage: vi.fn(async () => {}),
      onMessage: { addListener: (listener) => messageListeners.push(listener) },
    },
    action: {
      setBadgeText: vi.fn(),
      setBadgeBackgroundColor: vi.fn(),
    },
    storage: createChromeStorage(savedSettings),
    deliverMessage(message, sender = {}) {
      const responses = [];
      messageListeners.forEach((listener) => listener(message, sender, (response) => responses.push(response)));
      return responses;
    },
  };
}

// A stand-in for chrome.storage: local.get/set, and onChanged listeners told about every set, like Chrome does.
export function createChromeStorage(initialEntries = {}) {
  const entries = { ...initialEntries };
  const changeListeners = [];
  return {
    local: {
      get: vi.fn(async (key) => (key in entries ? { [key]: entries[key] } : {})),
      set: vi.fn(async (items) => {
        const changes = Object.fromEntries(
          Object.entries(items).map(([key, newValue]) => [key, { oldValue: entries[key], newValue }]),
        );
        Object.assign(entries, items);
        changeListeners.forEach((listener) => listener(changes, 'local'));
      }),
    },
    onChanged: { addListener: (listener) => changeListeners.push(listener) },
    entries,
  };
}

export function createYouTubeConfig() {
  const values = { INNERTUBE_CONTEXT: { client: { clientName: 'WEB' } } };
  return { get: (key) => values[key] };
}

export function createLocalStorage(initialEntries = {}) {
  const entries = new Map(Object.entries(initialEntries));
  return {
    getItem: (key) => (entries.has(key) ? entries.get(key) : null),
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
    entries,
  };
}
