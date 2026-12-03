import { describe, expect, it } from 'vitest';
import { MANIFEST_FILES, loadExtension, readManifest } from './helpers/load-extension.js';

describe('manifest', () => {
  const manifest = readManifest();
  const contentScript = manifest.content_scripts[0];

  it('asks for no permissions (README privacy promise)', () => {
    expect(manifest.permissions).toBeUndefined();
    expect(manifest.host_permissions).toBeUndefined();
  });

  it('runs only on www.youtube.com, in the page, before YouTube loads, in the top frame only', () => {
    expect(manifest.content_scripts).toHaveLength(1);
    expect(contentScript.matches).toEqual(['https://www.youtube.com/*']);
    expect(contentScript.world).toBe('MAIN');
    expect(contentScript.run_at).toBe('document_start');
    expect(contentScript.all_frames).toBeUndefined();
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
