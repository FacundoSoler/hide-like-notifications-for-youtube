// Runs in YouTube's own page context (manifest "world": "MAIN") so it can wrap
// window.fetch before YouTube's scripts load.
//
// 1. browse responses: removes LIKE notifications (icon.iconType === "LIKE")
//    from the data before YouTube renders the notification list.
// 2. get_unseen_count responses: replaces the bell number with the number of
//    non-LIKE notifications sent since you last opened the bell.
//
// Facts this relies on (from the HAR captures):
//   - notificationId is the sent time in microseconds since epoch.
//   - The list is NOT in chronological order, so we compare times, not positions.
//   - get_unseen_count only returns a number; opening the list resets it to 0.
//
// If anything fails, YouTube's original response is passed through untouched.

(() => {
  'use strict';

  const DEBUG = true; // logs "[YT-HLN] ..." lines to the DevTools console
  const MAX_PAGES = 4; // notification pages fetched per recount (~25 items each)
  const KEY_LAST_OPENED = 'yt-hln:lastOpenedUs';
  const KEY_COUNT = 'yt-hln:count';

  const log = (...a) => DEBUG && console.log('[YT-HLN]', ...a);
  const origFetch = window.fetch;

  // ---------- storage (youtube.com localStorage, shared across tabs) ----------
  const store = {
    get(k) {
      try {
        const v = localStorage.getItem(k);
        return v === null ? null : Number(v);
      } catch { return null; }
    },
    set(k, v) {
      try { localStorage.setItem(k, String(v)); } catch {}
    },
  };

  // ---------- JSON helpers ----------
  const isLike = (item) => item?.notificationRenderer?.icon?.iconType === 'LIKE';

  function collectNotifications(obj) {
    const items = [];
    let continuation = null;
    (function walk(o) {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!o || typeof o !== 'object') return;
      if (o.notificationRenderer) {
        const n = o.notificationRenderer;
        items.push({ id: Number(n.notificationId) || 0, like: n.icon?.iconType === 'LIKE' });
        return;
      }
      if (o.continuationItemRenderer) {
        continuation = o.continuationItemRenderer.continuationEndpoint
          ?.continuationCommand?.token || continuation;
        return;
      }
      Object.values(o).forEach(walk);
    })(obj);
    return { items, continuation };
  }

  function stripLikes(obj) {
    let removed = 0;
    (function walk(o) {
      if (Array.isArray(o)) {
        for (let i = o.length - 1; i >= 0; i--) {
          if (isLike(o[i])) { o.splice(i, 1); removed++; } else walk(o[i]);
        }
        return;
      }
      if (o && typeof o === 'object') Object.values(o).forEach(walk);
    })(obj);
    return removed;
  }

  function rebuildResponse(original, json) {
    const headers = new Headers(original.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    return new Response(JSON.stringify(json), {
      status: original.status,
      statusText: original.statusText,
      headers,
    });
  }

  // ---------- making our own innertube requests ----------
  let capturedHeaders = null; // headers from YouTube's latest youtubei request

  function captureHeaders(input, init) {
    try {
      const h = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      if ([...h.keys()].length) capturedHeaders = h;
    } catch {}
  }

  async function sapisidHash() {
    const m = document.cookie.match(/(?:^|;\s*)(?:SAPISID|__Secure-3PAPISID)=([^;]+)/);
    if (!m) return null;
    const ts = Math.floor(Date.now() / 1000);
    const data = new TextEncoder().encode(`${ts} ${m[1]} ${location.origin}`);
    const buf = await crypto.subtle.digest('SHA-1', data);
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `SAPISIDHASH ${ts}_${hex}`;
  }

  async function innertubeBrowse(extraBody) {
    const cfg = window.ytcfg;
    const context = cfg?.get?.('INNERTUBE_CONTEXT');
    if (!context) throw new Error('INNERTUBE_CONTEXT not available');

    const headers = new Headers(capturedHeaders || undefined);
    headers.delete('content-encoding');
    headers.delete('content-length');
    headers.set('content-type', 'application/json');
    if (!headers.has('authorization')) {
      const auth = await sapisidHash();
      if (auth) headers.set('authorization', auth);
    }
    if (!headers.has('x-origin')) headers.set('x-origin', location.origin);
    if (!headers.has('x-youtube-client-name')) headers.set('x-youtube-client-name', String(cfg.get('INNERTUBE_CONTEXT_CLIENT_NAME') ?? 1));
    if (!headers.has('x-youtube-client-version')) headers.set('x-youtube-client-version', String(cfg.get('INNERTUBE_CLIENT_VERSION') ?? ''));
    if (!headers.has('x-goog-authuser')) headers.set('x-goog-authuser', String(cfg.get('SESSION_INDEX') ?? 0));

    const res = await origFetch.call(window, '/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({ context, ...extraBody }),
    });
    if (!res.ok) throw new Error(`browse HTTP ${res.status}`);
    return res.json();
  }

  // ---------- counting ----------
  let inflight = null;

  async function countNonLikeSince(serverUnseen) {
    let lastOpened = store.get(KEY_LAST_OPENED);
    const all = [];
    let token = null;

    for (let page = 0; page < MAX_PAGES; page++) {
      const json = await innertubeBrowse(page === 0 ? { browseId: 'FEnotifications_inbox' } : { continuation: token });
      const { items, continuation } = collectNotifications(json);
      all.push(...items);
      token = continuation;
      if (!token) break;

      if (lastOpened === null) {
        // First run: we only know how many are unseen, so fetch enough to rank them.
        if (all.length > serverUnseen) break;
      } else if (!items.some((it) => it.id > lastOpened)) {
        // This page had nothing new; later pages are very unlikely to.
        break;
      }
    }

    if (lastOpened === null) {
      // First run: the unseen ones are the N most recently sent.
      const ids = all.map((it) => it.id).sort((a, b) => b - a);
      lastOpened = serverUnseen < ids.length ? ids[serverUnseen] : (ids[ids.length - 1] ?? 1) - 1;
      store.set(KEY_LAST_OPENED, lastOpened);
      log('first run: inferred last-opened time', new Date(lastOpened / 1000).toLocaleString());
    }

    const fresh = all.filter((it) => it.id > lastOpened);
    const count = fresh.filter((it) => !it.like).length;
    log(`fetched ${all.length} notifications; ${fresh.length} new since last open; ${fresh.length - count} are likes; showing ${count}`);
    return count;
  }

  async function handleUnseenCount(response) {
    const json = await response.clone().json();
    const action = (json.actions || []).find((a) => a.updateNotificationsUnseenCountAction)
      ?.updateNotificationsUnseenCountAction;
    if (!action || typeof action.unseenCount !== 'number') return response;

    const serverUnseen = action.unseenCount;
    let count;
    if (serverUnseen > 0) {
      inflight = inflight || countNonLikeSince(serverUnseen).finally(() => { inflight = null; });
      count = await inflight;
      store.set(KEY_COUNT, count);
    } else if (store.get(KEY_LAST_OPENED) === null) {
      // First run and YouTube says everything is seen: start tracking from now.
      store.set(KEY_LAST_OPENED, Date.now() * 1000);
      count = 0;
    } else {
      // Nothing new on YouTube's side. Our own background fetch can reset YouTube's
      // counter, so keep showing the number we last computed.
      count = store.get(KEY_COUNT) ?? 0;
    }

    log(`bell: YouTube says ${serverUnseen}, showing ${count}`);
    action.unseenCount = count;
    return rebuildResponse(response, json);
  }

  async function handleBrowse(response) {
    const text = await response.clone().text();
    if (!text.includes('notificationRenderer')) return response;

    const json = JSON.parse(text);
    const isInboxOpen = text.includes('multiPageMenuNotificationSectionRenderer');
    if (isInboxOpen) {
      // You opened the bell: everything up to now counts as seen.
      store.set(KEY_LAST_OPENED, Date.now() * 1000);
      store.set(KEY_COUNT, 0);
      log('bell opened: count reset');
    }
    const removed = stripLikes(json);
    log(`removed ${removed} like notification(s) from the list`);
    return rebuildResponse(response, json);
  }

  // ---------- fetch wrapper ----------
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    const isUnseen = url.includes('/youtubei/v1/notification/get_unseen_count');
    const isBrowse = url.includes('/youtubei/v1/browse');
    if (url.includes('/youtubei/v1/')) captureHeaders(input, init);

    const response = await origFetch.apply(this, arguments);
    if (!(isUnseen || isBrowse) || !response.ok) return response;

    try {
      return isUnseen ? await handleUnseenCount(response) : await handleBrowse(response);
    } catch (err) {
      log('error, passing YouTube response through unchanged:', err);
      return response;
    }
  };
})();
