// Fallback for content.css: tags like notifications by their text, in case
// YouTube changes the thumbs-up icon and the CSS :has() rule stops matching.
// YouTube reuses notification elements when the list re-renders, so every
// scan re-checks each item and also removes the tag when it no longer applies.

(() => {
  const ATTR = 'data-hide-like-notif';
  const LIKE_ICON_PATH_PREFIX = 'M9.221 1.795';
  // "You got a like", "You got 18 likes", "You got 1K likes", "You got 1.2M likes"
  const LIKE_TEXT = /^\s*You got\s+(?:an?|[\d.,]+\s*[KMB]?)\s+likes?\b/i;

  function isLikeNotification(el) {
    const path = el.querySelector('#avatar.icon-avatar svg path');
    if (path && (path.getAttribute('d') || '').startsWith(LIKE_ICON_PATH_PREFIX)) {
      return true;
    }
    const msg = el.querySelector('.message');
    return !!msg && LIKE_TEXT.test(msg.textContent || '');
  }

  function scan() {
    for (const el of document.querySelectorAll('ytd-notification-renderer')) {
      if (isLikeNotification(el)) {
        if (!el.hasAttribute(ATTR)) el.setAttribute(ATTR, '');
      } else if (el.hasAttribute(ATTR)) {
        el.removeAttribute(ATTR);
      }
    }
  }

  let queued = false;
  function queueScan() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      scan();
    });
  }

  new MutationObserver(queueScan).observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  queueScan();
})();
