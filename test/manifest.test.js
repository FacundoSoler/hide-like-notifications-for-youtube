import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MANIFEST_FILES, loadExtension, readManifest } from './helpers/load-extension.js';

describe('manifest', () => {
  const manifest = readManifest();
  const [pageScript, errorRelayScript] = manifest.content_scripts;

  it('asks only for "storage", for the popup switch, and no site access (README privacy promise)', () => {
    expect(manifest.permissions).toEqual(['storage']);
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.optional_permissions).toBeUndefined();
  });

  it('runs the page scripts only on www.youtube.com, in the page, before YouTube loads, in the top frame only', () => {
    expect(manifest.content_scripts).toHaveLength(2);
    expect(pageScript.matches).toEqual(['https://www.youtube.com/*']);
    expect(pageScript.world).toBe('MAIN');
    expect(pageScript.run_at).toBe('document_start');
    expect(pageScript.all_frames).toBeUndefined();
  });

  it('runs the error and settings relays on the same pages, in Chrome\'s isolated world, from the start', () => {
    expect(errorRelayScript.matches).toEqual(pageScript.matches);
    expect(errorRelayScript.js).toEqual(['bridge/error-relay.js', 'bridge/settings-relay.js']);
    expect(errorRelayScript.world).toBeUndefined();
    expect(errorRelayScript.run_at).toBe('document_start');
  });

  it('points to files that exist', () => {
    const referencedFiles = [
      ...manifest.content_scripts.flatMap((contentScript) => contentScript.js),
      manifest.background.service_worker,
      manifest.action.default_popup,
    ];
    for (const file of referencedFiles) {
      expect(existsSync(new URL(`../src/${file}`, import.meta.url)), file).toBe(true);
    }
  });

  it('loads the logger first, the YouTube API before the interceptor, and the interceptor last', () => {
    expect(MANIFEST_FILES[0]).toBe('services/logger.js');
    expect(MANIFEST_FILES.indexOf('services/youtube-api.js'))
      .toBeLessThan(MANIFEST_FILES.indexOf('interceptors/fetch-interceptor.js'));
    expect(MANIFEST_FILES.at(-1)).toBe('interceptors/fetch-interceptor.js');
  });

  it('loads every file without errors and wraps fetch', () => {
    const youtubeFetch = async () => new Response('');
    const { page, loadErrors } = loadExtension({ youtubeFetch });
    expect(loadErrors).toEqual([]);
    expect(page.fetch).not.toBe(youtubeFetch);
  });
});
