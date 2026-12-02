// Fallback for content.css: tags like notifications by their text, in case
// YouTube changes the thumbs-up icon and the CSS :has() rule stops matching.
// YouTube reuses notification elements when the list re-renders, so every
// pass re-checks each item and also removes the tag when it no longer applies.

(() => {
  const TAG_ATTRIBUTE = 'data-hide-like-notif';
  const LIKE_ICON_PATH_PREFIX = 'M9.221 1.795';
  // "You got a like", "You got 18 likes", "You got 1K likes", "You got 1.2M likes"
  const LIKE_TEXT = /^\s*You got\s+(?:an?|[\d.,]+\s*[KMB]?)\s+likes?\b/i;

  let isTaggingScheduled = false;

  function scheduleLikeNotificationTagging() {
    if (isTaggingScheduled) {
      return;
    }
    isTaggingScheduled = true;
    requestAnimationFrame(() => {
      isTaggingScheduled = false;
      tagLikeNotifications();
    });
  }

  function tagLikeNotifications() {
    for (const notificationElement of document.querySelectorAll('ytd-notification-renderer')) {
      updateLikeTag(notificationElement);
    }
  }

  function updateLikeTag(notificationElement) {
    const isTagged = notificationElement.hasAttribute(TAG_ATTRIBUTE);
    const isLike = isLikeNotification(notificationElement);
    if (isLike && !isTagged) {
      notificationElement.setAttribute(TAG_ATTRIBUTE, '');
      return;
    }
    if (!isLike && isTagged) {
      notificationElement.removeAttribute(TAG_ATTRIBUTE);
    }
  }

  function isLikeNotification(notificationElement) {
    const iconPath = notificationElement.querySelector('#avatar.icon-avatar svg path');
    if (iconPath && (iconPath.getAttribute('d') || '').startsWith(LIKE_ICON_PATH_PREFIX)) {
      return true;
    }
    const messageElement = notificationElement.querySelector('.message');
    return !!messageElement && LIKE_TEXT.test(messageElement.textContent || '');
  }

  new MutationObserver(scheduleLikeNotificationTagging).observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  scheduleLikeNotificationTagging();
})();
