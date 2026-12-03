// The popup: the "Hide all LIKES notifications" switch (#7), the extension errors with Report and Clear (#4)
// and the Star on GitHub link.
// It runs popup/report-link.js and popup/popup.js against a fake popup page and a fake YouTube tab.

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runScript } from './helpers/load-extension.js';

const POPUP_ELEMENT_IDS = ['version', 'hide-likes', 'status', 'report', 'clear'];

afterEach(() => {
  vi.restoreAllMocks();
});

function createPopupPage() {
  const elements = Object.fromEntries(POPUP_ELEMENT_IDS.map((id) => [id, createElement()]));
  return { getElementById: (id) => elements[id], elements };
}

function createElement() {
  const listeners = {};
  return {
    textContent: '',
    href: '',
    hidden: false,
    disabled: true,
    checked: false,
    addEventListener: (eventName, listener) => {
      listeners[eventName] = listener;
    },
    trigger: (eventName, event) => listeners[eventName](event),
  };
}

// youtubeTab: how the active tab answers popup requests, or null when no extension script answers (not YouTube).
function openPopup(youtubeTab) {
  const document = createPopupPage();
  const window = {};
  const chrome = {
    runtime: { getManifest: () => ({ version: '2.1.0' }) },
    tabs: {
      query: async () => [{ id: 7 }],
      sendMessage: vi.fn(async (tabId, request) => {
        if (youtubeTab === null) throw new Error('Could not establish connection. Receiving end does not exist.');
        return youtubeTab(request);
      }),
    },
  };
  const navigator = { userAgent: 'Mozilla/5.0 Chrome/131.0.6778.86 Safari/537.36' };

  runScript('popup/report-link.js', { window });
  runScript('popup/popup.js', { window, document, chrome, navigator });
  return { elements: document.elements, chrome };
}

function createYouTubeTab({ isHidingLikes = false, savedErrors = [] } = {}) {
  const tabState = { isHidingLikes, savedErrors };
  const answersByType = {
    'get-hide-likes': () => tabState.isHidingLikes,
    'set-hide-likes': (request) => {
      tabState.isHidingLikes = request.isOn;
      return tabState.isHidingLikes;
    },
    'get-saved-errors': () => tabState.savedErrors,
    'clear-saved-errors': () => {
      tabState.savedErrors = [];
      return tabState.savedErrors;
    },
  };
  return (request) => answersByType[request.type](request);
}

async function waitForPopup(elements) {
  await vi.waitFor(() => expect(elements.status.textContent).not.toBe(''));
}

describe('popup: the "Hide all LIKES notifications" switch', () => {
  it('shows the switch off by default on a YouTube tab, and lets the user change it', async () => {
    const { elements } = openPopup(createYouTubeTab());
    await waitForPopup(elements);

    expect(elements['hide-likes'].checked).toBe(false);
    expect(elements['hide-likes'].disabled).toBe(false);
  });

  it('shows the switch on when the YouTube tab says hiding is on', async () => {
    const { elements } = openPopup(createYouTubeTab({ isHidingLikes: true }));
    await waitForPopup(elements);

    expect(elements['hide-likes'].checked).toBe(true);
  });

  it('saves the new value through the YouTube tab and shows what was saved', async () => {
    const { elements, chrome } = openPopup(createYouTubeTab());
    await waitForPopup(elements);
    const toggle = elements['hide-likes'];

    toggle.checked = true;
    await toggle.trigger('change', { target: toggle });

    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(7, { type: 'set-hide-likes', isOn: true });
    expect(toggle.checked).toBe(true);
    expect(toggle.disabled).toBe(false);
  });

  it('shows the switch off and disabled when the tab isn\'t YouTube (nothing answers)', async () => {
    const { elements } = openPopup(null);
    await waitForPopup(elements);

    expect(elements['hide-likes'].checked).toBe(false);
    expect(elements['hide-likes'].disabled).toBe(true);
    expect(elements.status.textContent).toContain('Open a YouTube tab');
  });

  it('shows the switch off and disabled when saving fails because the tab stopped answering', async () => {
    let isAnswering = true;
    const youtubeTab = createYouTubeTab();
    const { elements, chrome } = openPopup(youtubeTab);
    await waitForPopup(elements);
    chrome.tabs.sendMessage.mockImplementation(async (tabId, request) => {
      if (!isAnswering) throw new Error('Extension context invalidated.');
      return youtubeTab(request);
    });
    isAnswering = false;
    const toggle = elements['hide-likes'];

    toggle.checked = true;
    await toggle.trigger('change', { target: toggle });

    expect(toggle.checked).toBe(false);
    expect(toggle.disabled).toBe(true);
  });
});

describe('popup: extension errors', () => {
  it('says there are no extension errors and hides Clear', async () => {
    const { elements } = openPopup(createYouTubeTab());
    await waitForPopup(elements);

    expect(elements.status.textContent).toBe('No extension errors.');
    expect(elements.clear.hidden).toBe(true);
  });

  it('shows only the number of errors, not their text, and offers Clear', async () => {
    const savedErrors = [{ time: 1_000, message: 'secret detail' }, { time: 2_000, message: 'other detail' }];
    const { elements } = openPopup(createYouTubeTab({ savedErrors }));
    await waitForPopup(elements);

    expect(elements.status.textContent).toContain('Extension errors: 2');
    expect(elements.status.textContent).not.toContain('secret detail');
    expect(elements.clear.hidden).toBe(false);
  });

  it('puts the errors and versions in the Report link', async () => {
    const savedErrors = [{ time: 1_000, message: 'notification list came back empty' }];
    const { elements } = openPopup(createYouTubeTab({ savedErrors }));
    await waitForPopup(elements);
    const reportUrl = new URL(elements.report.href);

    expect(reportUrl.searchParams.get('extension-version')).toBe('2.1.0');
    expect(reportUrl.searchParams.get('browser-version')).toBe('131.0.6778.86');
    expect(reportUrl.searchParams.get('console-lines')).toContain('notification list came back empty');
    expect(elements.version.textContent).toBe('Version 2.1.0');
  });

  it('empties the list when Clear is pressed', async () => {
    const { elements } = openPopup(createYouTubeTab({ savedErrors: [{ time: 1_000, message: 'failed' }] }));
    await waitForPopup(elements);

    await elements.clear.trigger('click');

    expect(elements.status.textContent).toBe('No extension errors.');
    expect(elements.clear.hidden).toBe(true);
  });
});

describe('popup: the Star on GitHub link', () => {
  const REPOSITORY_URL = 'https://github.com/FacundoSoler/hide-like-notifications-for-youtube';
  const popupHtml = readFileSync(new URL('../src/popup/popup.html', import.meta.url), 'utf8');

  it('opens the repository\'s main page in a new tab', () => {
    const starLink = popupHtml.match(/<a id="star"[^>]*>/)[0];

    expect(starLink).toContain(`href="${REPOSITORY_URL}"`);
    expect(starLink).toContain('target="_blank"');
    expect(starLink).toContain('rel="noopener"');
  });

  it('links to no other web address, so the inline icons load nothing (README privacy promise)', () => {
    expect(popupHtml.match(/https?:\/\/[^"\s]+/g)).toEqual([REPOSITORY_URL]);
  });
});
