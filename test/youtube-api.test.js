import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createYouTubeConfig, loadExtension } from './helpers/load-extension.js';
import { BROWSE_URL, jsonResponse, notificationsPageBody } from './helpers/youtube-responses.js';

const API_FILES = ['services/logger.js', 'services/notifications-parser.js', 'services/youtube-api.js'];

let consoleError;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getNotificationsPage', () => {
  it('requests the first page with a POST to youtube.com\'s browse endpoint and the inbox id', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();

    await youtubeApi.getNotificationsPage(null);

    const [url, init] = youtubeFetch.mock.calls[0];
    expect(url).toBe(BROWSE_URL);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body)).toEqual({
      context: createYouTubeConfig().get('INNERTUBE_CONTEXT'),
      browseId: 'FEnotifications_inbox',
    });
  });

  it('requests the next page with its continuation token and no inbox id', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();

    await youtubeApi.getNotificationsPage('next-page-token');

    const requestBody = JSON.parse(youtubeFetch.mock.calls[0][1].body);
    expect(requestBody.continuation).toBe('next-page-token');
    expect(requestBody).not.toHaveProperty('browseId');
  });

  it('passes the abort signal on to the request', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();
    const abortController = new AbortController();

    await youtubeApi.getNotificationsPage(null, abortController.signal);

    expect(youtubeFetch.mock.calls[0][1].signal).toBe(abortController.signal);
  });

  it('returns the parsed notifications and the next page token', async () => {
    const pageBody = notificationsPageBody({
      notifications: [{ sentAt: 1000 }, { sentAt: 2000, isLike: true }],
      nextPageToken: 'next-page-token',
    });
    const { youtubeApi } = loadYouTubeApi({ responseBody: pageBody });

    const page = await youtubeApi.getNotificationsPage(null);

    expect(page).toEqual({
      notifications: [{ sentAt: 1000, isLike: false }, { sentAt: 2000, isLike: true }],
      nextPageToken: 'next-page-token',
    });
  });

  it('throws without sending a request when YouTube\'s config is missing', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi({ ytcfg: null });

    await expect(youtubeApi.getNotificationsPage(null)).rejects.toThrow('client context');
    expect(youtubeFetch).not.toHaveBeenCalled();
  });

  it('throws when YouTube\'s config has no client context', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi({ ytcfg: { get: () => undefined } });

    await expect(youtubeApi.getNotificationsPage(null)).rejects.toThrow('client context');
    expect(youtubeFetch).not.toHaveBeenCalled();
  });

  it('throws with the status when YouTube answers with an error', async () => {
    const youtubeFetch = vi.fn(async () => new Response('unauthorized', { status: 401 }));
    const { youtubeApi } = loadYouTubeApi({ youtubeFetch });

    await expect(youtubeApi.getNotificationsPage(null)).rejects.toThrow('401');
  });
});

describe('request headers', () => {
  it('reuses headers captured from YouTube\'s init object, without its body headers', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();
    youtubeApi.rememberYouTubeHeaders(BROWSE_URL, { headers: {
      authorization: 'sign-in header',
      'content-length': '123',
      'content-encoding': 'gzip',
      'content-type': 'text/plain',
    } });

    await youtubeApi.getNotificationsPage(null);

    const sentHeaders = youtubeFetch.mock.calls[0][1].headers;
    expect(sentHeaders.get('authorization')).toBe('sign-in header');
    expect(sentHeaders.has('content-length')).toBe(false);
    expect(sentHeaders.has('content-encoding')).toBe(false);
    expect(sentHeaders.get('content-type')).toBe('application/json');
  });

  it('reuses headers captured from a Request input', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();
    const youtubeRequest = new Request('https://www.youtube.com/youtubei/v1/next', {
      headers: { authorization: 'sign-in header' },
    });
    youtubeApi.rememberYouTubeHeaders(youtubeRequest);

    await youtubeApi.getNotificationsPage(null);

    expect(youtubeFetch.mock.calls[0][1].headers.get('authorization')).toBe('sign-in header');
  });

  it('sends only the content type when no headers were captured', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();

    await youtubeApi.getNotificationsPage(null);

    const sentHeaders = youtubeFetch.mock.calls[0][1].headers;
    expect([...sentHeaders.entries()]).toEqual([['content-type', 'application/json']]);
  });

  it('keeps the previous headers when a later call has none', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();
    youtubeApi.rememberYouTubeHeaders(BROWSE_URL, { headers: { authorization: 'sign-in header' } });
    youtubeApi.rememberYouTubeHeaders(BROWSE_URL);
    youtubeApi.rememberYouTubeHeaders(BROWSE_URL, { headers: {} });

    await youtubeApi.getNotificationsPage(null);

    expect(youtubeFetch.mock.calls[0][1].headers.get('authorization')).toBe('sign-in header');
  });

  it('logs instead of throwing on headers it can\'t read, and keeps the previous ones', async () => {
    const { youtubeApi, youtubeFetch } = loadYouTubeApi();
    youtubeApi.rememberYouTubeHeaders(BROWSE_URL, { headers: { authorization: 'sign-in header' } });

    expect(() => youtubeApi.rememberYouTubeHeaders(BROWSE_URL, { headers: { 'invalid name': 'value' } }))
      .not.toThrow();
    await youtubeApi.getNotificationsPage(null);

    expect(consoleError).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('headers'), expect.any(TypeError));
    expect(youtubeFetch.mock.calls[0][1].headers.get('authorization')).toBe('sign-in header');
  });
});

function loadYouTubeApi({ ytcfg = createYouTubeConfig(), responseBody = notificationsPageBody({}),
  youtubeFetch } = {}) {
  const fetchMock = youtubeFetch || vi.fn(async () => jsonResponse(responseBody));
  const { page } = loadExtension({ youtubeFetch: fetchMock, ytcfg, files: API_FILES });
  return { youtubeApi: page.hideLikeNotifications.youtubeApi, youtubeFetch: fetchMock };
}
