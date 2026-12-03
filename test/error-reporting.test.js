// Issue #4: errors travel from YouTube's page (logger) to the isolated-world relay, which saves them,
// then to the icon badge and the pre-filled bug report.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChromeApi, createLocalStorage, loadExtension, runScript } from './helpers/load-extension.js';

const ERROR_EVENT = 'yt-hln:error';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('logger: announcing errors to the extension', () => {
  function loadLogger() {
    const { page } = loadExtension({ files: ['services/logger.js'] });
    const announcedLines = [];
    page.addEventListener(ERROR_EVENT, (event) => announcedLines.push(event.detail));
    return { page, logError: page.hideLikeNotifications.logger.logError, announcedLines };
  }

  it('announces each error as one line of text, with errors written as "Name: message"', () => {
    const { logError, announcedLines } = loadLogger();

    logError('error, passing YouTube response through unchanged:', new TypeError('browse HTTP 401'));

    expect(announcedLines).toEqual(['error, passing YouTube response through unchanged: TypeError: browse HTTP 401']);
  });

  it('still logs to the console with the [YT-HLN] prefix', () => {
    const { logError } = loadLogger();

    logError('something failed');

    expect(console.error).toHaveBeenCalledWith('[YT-HLN]', 'something failed');
  });

  it('never throws, even when the page event can\'t be sent', () => {
    const { page, logError } = loadLogger();
    page.dispatchEvent = () => { throw new Error('blocked'); };

    expect(() => logError('something failed')).not.toThrow();
    expect(console.error).toHaveBeenCalledWith('[YT-HLN]', expect.stringContaining('popup'), expect.any(Error));
  });

  it('doesn\'t announce normal log lines', () => {
    const { page, announcedLines } = loadLogger();

    page.hideLikeNotifications.logger.log('bell: YouTube says 3, showing 1');

    expect(announcedLines).toEqual([]);
  });
});

describe('bridge/error-relay.js', () => {
  const SAVED_ERRORS_KEY = 'yt-hln:errors';

  function loadRelay(storedEntries = {}) {
    const page = new EventTarget();
    const chrome = createChromeApi();
    const localStorage = createLocalStorage(storedEntries);
    runScript('bridge/error-relay.js', { window: page, chrome, localStorage });
    return { page, chrome, localStorage };
  }

  function announceError(page, errorLine) {
    page.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: errorLine }));
  }

  function getSavedErrors(chrome) {
    const [savedErrors] = chrome.deliverMessage({ type: 'get-saved-errors' });
    return savedErrors;
  }

  it('tells the background on page load that there are no saved errors, so the badge stays off', () => {
    const { chrome } = loadRelay();

    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'errors-changed', hasErrors: false });
  });

  it('tells the background on page load about errors saved earlier, so the badge comes back after a reload', () => {
    const { chrome } = loadRelay({ [SAVED_ERRORS_KEY]: JSON.stringify([{ time: 1, message: 'old error' }]) });

    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'errors-changed', hasErrors: true });
  });

  it('saves each announced error in localStorage and tells the background, so the badge shows', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const { page, chrome, localStorage } = loadRelay();

    announceError(page, 'notification list came back empty');

    expect(chrome.runtime.sendMessage).toHaveBeenLastCalledWith({ type: 'errors-changed', hasErrors: true });
    expect(JSON.parse(localStorage.getItem(SAVED_ERRORS_KEY)))
      .toEqual([{ time: 1_000, message: 'notification list came back empty' }]);
    expect(getSavedErrors(chrome)).toEqual([{ time: 1_000, message: 'notification list came back empty' }]);
    vi.useRealTimers();
  });

  it('shares one list across tabs: a second tab sees the first tab\'s errors', () => {
    const firstTab = loadRelay();
    announceError(firstTab.page, 'error in the first tab');

    const secondTab = loadRelay(Object.fromEntries(firstTab.localStorage.entries));

    expect(getSavedErrors(secondTab.chrome).map((x) => x.message)).toEqual(['error in the first tab']);
  });

  it('keeps only the 20 most recent errors', () => {
    const { page, chrome } = loadRelay();

    for (let errorNumber = 1; errorNumber <= 25; errorNumber++) {
      announceError(page, `error ${errorNumber}`);
    }
    const savedErrors = getSavedErrors(chrome);

    expect(savedErrors).toHaveLength(20);
    expect(savedErrors[0].message).toBe('error 6');
    expect(savedErrors.at(-1).message).toBe('error 25');
  });

  it('clears the saved errors when the popup asks, and tells the background to hide the badge', () => {
    const { page, chrome, localStorage } = loadRelay();
    announceError(page, 'something failed');

    const [remainingErrors] = chrome.deliverMessage({ type: 'clear-saved-errors' });

    expect(remainingErrors).toEqual([]);
    expect(localStorage.getItem(SAVED_ERRORS_KEY)).toBeNull();
    expect(chrome.runtime.sendMessage).toHaveBeenLastCalledWith({ type: 'errors-changed', hasErrors: false });
  });

  it('ignores page events that don\'t carry text', () => {
    const { page, chrome } = loadRelay();

    page.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: { message: 'not text' } }));

    expect(getSavedErrors(chrome)).toEqual([]);
  });

  it('treats unreadable saved errors as none, and logs it instead of throwing', () => {
    const { chrome } = loadRelay({ [SAVED_ERRORS_KEY]: 'not json' });

    expect(getSavedErrors(chrome)).toEqual([]);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('[YT-HLN]'), expect.any(SyntaxError));
  });

  it('logs instead of throwing when localStorage can\'t be written', () => {
    const { page, localStorage } = loadRelay();
    localStorage.setItem = () => { throw new Error('QuotaExceededError'); };

    expect(() => announceError(page, 'something failed')).not.toThrow();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('could not save'), expect.any(Error));
  });

  it('answers only the popup\'s requests', () => {
    const { chrome } = loadRelay();

    expect(chrome.deliverMessage({ type: 'something-else' })).toEqual([]);
  });

  it('logs instead of throwing when the extension can\'t be reached (reloaded while the tab stayed open)', async () => {
    const { page, chrome } = loadRelay();
    chrome.runtime.sendMessage.mockRejectedValue(new Error('Extension context invalidated.'));

    announceError(page, 'something failed');
    await vi.waitFor(() => expect(console.error).toHaveBeenCalled());

    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('[YT-HLN]'), expect.any(Error));
  });
});

describe('background/error-badge.js', () => {
  function loadBadge() {
    const chrome = createChromeApi();
    runScript('background/error-badge.js', { chrome });
    return chrome;
  }

  it('shows "!" on the icon while saved extension errors exist', () => {
    const chrome = loadBadge();

    chrome.deliverMessage({ type: 'errors-changed', hasErrors: true });

    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '!' });
  });

  it('hides the badge when there are no saved errors', () => {
    const chrome = loadBadge();

    chrome.deliverMessage({ type: 'errors-changed', hasErrors: false });

    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });

  it('ignores other messages', () => {
    const chrome = loadBadge();

    chrome.deliverMessage({ type: 'something-else' });

    expect(chrome.action.setBadgeText).not.toHaveBeenCalled();
  });
});

describe('popup/report-link.js', () => {
  function loadReportLink() {
    const page = {};
    runScript('popup/report-link.js', { window: page });
    return page.hideLikeNotifications.reportLink;
  }

  it('opens the bug report form on GitHub, pre-filled with the versions and the recent errors', () => {
    const { buildReportUrl } = loadReportLink();

    const reportUrl = new URL(buildReportUrl({
      extensionVersion: '2.0.0',
      browserVersion: '131.0.6778.86',
      recentErrors: [
        { time: Date.UTC(2026, 11, 3, 10, 0, 0), message: 'notification list came back empty' },
        { time: Date.UTC(2026, 11, 3, 10, 5, 0), message: 'TypeError: browse HTTP 401' },
      ],
    }));

    expect(reportUrl.origin + reportUrl.pathname)
      .toBe('https://github.com/FacundoSoler/hide-like-notifications-for-youtube/issues/new');
    expect(reportUrl.searchParams.get('template')).toBe('bug_report.yml');
    expect(reportUrl.searchParams.get('extension-version')).toBe('2.0.0');
    expect(reportUrl.searchParams.get('browser-version')).toBe('131.0.6778.86');
    expect(reportUrl.searchParams.get('console-lines')).toBe(
      '2026-12-03T10:00:00.000Z [YT-HLN] notification list came back empty\n'
      + '2026-12-03T10:05:00.000Z [YT-HLN] TypeError: browse HTTP 401',
    );
  });

  it('leaves the console lines empty when there were no errors', () => {
    const { buildReportUrl } = loadReportLink();

    const reportUrl = new URL(buildReportUrl({ extensionVersion: '2.0.0', browserVersion: '131', recentErrors: [] }));

    expect(reportUrl.searchParams.has('console-lines')).toBe(false);
  });

  it('reads the Chrome version from the browser\'s user agent', () => {
    const { getBrowserVersion } = loadReportLink();

    expect(getBrowserVersion('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0.6778.86 Safari/537.36'))
      .toBe('131.0.6778.86');
    expect(getBrowserVersion('SomethingElse/1.0')).toBe('unknown');
  });

  it('uses the same field ids as the bug report form', async () => {
    const { readFileSync } = await import('node:fs');
    const bugReportForm = readFileSync(new URL('../.github/ISSUE_TEMPLATE/bug_report.yml', import.meta.url), 'utf8');

    for (const fieldId of ['console-lines', 'extension-version', 'browser-version']) {
      expect(bugReportForm).toContain(`id: ${fieldId}`);
    }
  });
});
