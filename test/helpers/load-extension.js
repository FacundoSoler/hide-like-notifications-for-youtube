// Runs the extension's src/ files in a fake YouTube page, in the order manifest.json lists them,
// the way Chrome injects them. Each file runs on its own, so one failing file doesn't stop the next.

import { readFileSync } from 'node:fs';

const SOURCE_FOLDER = new URL('../../src/', import.meta.url);

export const MANIFEST_FILES = readManifest().content_scripts[0].js;

export function readManifest() {
  return JSON.parse(readFileSync(new URL('manifest.json', SOURCE_FOLDER), 'utf8'));
}

export function loadExtension({ youtubeFetch, ytcfg = createYouTubeConfig(), localStorage = createLocalStorage(),
  files = MANIFEST_FILES } = {}) {
  const page = { fetch: youtubeFetch, ytcfg };
  const loadErrors = [];

  for (const file of files) {
    const sourceCode = readFileSync(new URL(file, SOURCE_FOLDER), 'utf8');
    try {
      new Function('window', 'localStorage', sourceCode)(page, localStorage);
    } catch (error) {
      loadErrors.push({ file, error });
    }
  }
  return { page, localStorage, loadErrors };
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
    entries,
  };
}
