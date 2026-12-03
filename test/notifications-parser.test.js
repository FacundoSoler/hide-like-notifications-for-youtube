import { beforeEach, describe, expect, it } from 'vitest';
import { loadExtension } from './helpers/load-extension.js';
import {
  continuationItem, notificationItem, notificationsPageBody, unseenCountBody,
} from './helpers/youtube-responses.js';

const SENT_AT = 1700000000000;

let notificationsParser;

beforeEach(() => {
  const { page } = loadExtension({ files: ['services/logger.js', 'services/notifications-parser.js'] });
  notificationsParser = page.hideLikeNotifications.notificationsParser;
});

describe('containsNotifications and isBellListOpened', () => {
  it('detect their marker in the response text', () => {
    const bellOpenedBody = notificationsPageBody({ notifications: [{ sentAt: SENT_AT }], isBellOpened: true });
    const bellOpenedText = JSON.stringify(bellOpenedBody);
    const otherText = JSON.stringify({ contents: { videos: [] } });

    expect(notificationsParser.containsNotifications(bellOpenedText)).toBe(true);
    expect(notificationsParser.isBellListOpened(bellOpenedText)).toBe(true);
    expect(notificationsParser.containsNotifications(otherText)).toBe(false);
    expect(notificationsParser.isBellListOpened(otherText)).toBe(false);
  });

  it('does not treat a background notifications page as the bell being opened', () => {
    const backgroundText = JSON.stringify(notificationsPageBody({ notifications: [{ sentAt: SENT_AT }] }));

    expect(notificationsParser.isBellListOpened(backgroundText)).toBe(false);
  });
});

describe('findUnseenCountAction', () => {
  it('returns the action object itself, so the caller can change the number', () => {
    const responseBody = { actions: [{ otherAction: {} }, ...unseenCountBody(7).actions] };

    const unseenCountAction = notificationsParser.findUnseenCountAction(responseBody);

    expect(unseenCountAction).toBe(responseBody.actions[1].updateNotificationsUnseenCountAction);
    expect(unseenCountAction.unseenCount).toBe(7);
  });

  it('returns null when there is no usable unseen count', () => {
    expect(notificationsParser.findUnseenCountAction({})).toBeNull();
    expect(notificationsParser.findUnseenCountAction({ actions: [{ otherAction: {} }] })).toBeNull();
    expect(notificationsParser.findUnseenCountAction(unseenCountBody('7'))).toBeNull();
  });
});

describe('parseNotificationsPage', () => {
  it('converts notificationId from microseconds to milliseconds, rounding down', () => {
    const responseBody = { items: [{ notificationRenderer: { notificationId: '1700000000000999' } }] };

    const { notifications } = notificationsParser.parseNotificationsPage(responseBody);

    expect(notifications).toEqual([{ sentAt: SENT_AT, isLike: false }]);
  });

  it('marks likes by icon type and treats replies without an icon as not likes', () => {
    const responseBody = notificationsPageBody({ notifications: [
      { sentAt: SENT_AT, isLike: true },
      { sentAt: SENT_AT + 1 },
    ] });

    const { notifications } = notificationsParser.parseNotificationsPage(responseBody);

    expect(notifications).toEqual([
      { sentAt: SENT_AT, isLike: true },
      { sentAt: SENT_AT + 1, isLike: false },
    ]);
  });

  it('finds notifications nested at any depth and returns the continuation token', () => {
    const responseBody = notificationsPageBody({
      notifications: [{ sentAt: SENT_AT }],
      nextPageToken: 'next-page',
      isBellOpened: true,
    });
    responseBody.extra = { deeper: [[{ wrapper: notificationItem({ sentAt: SENT_AT + 5, isLike: true }) }]] };

    const { notifications, nextPageToken } = notificationsParser.parseNotificationsPage(responseBody);

    expect(notifications).toEqual([
      { sentAt: SENT_AT, isLike: false },
      { sentAt: SENT_AT + 5, isLike: true },
    ]);
    expect(nextPageToken).toBe('next-page');
  });

  it('keeps the last continuation token, ignoring a continuation without one', () => {
    const responseBody = { items: [
      continuationItem('first-page'),
      continuationItem('second-page'),
      { continuationItemRenderer: {} },
    ] };

    const { nextPageToken } = notificationsParser.parseNotificationsPage(responseBody);

    expect(nextPageToken).toBe('second-page');
  });

  it('returns an empty list and no token for unrelated JSON', () => {
    const unrelatedBody = { contents: { videos: [{ title: 'Sample' }] }, count: 3 };

    const result = notificationsParser.parseNotificationsPage(unrelatedBody);

    expect(result).toEqual({ notifications: [], nextPageToken: null });
  });

  it.each([
    ['missing', undefined],
    ['not a number', 'abc'],
    ['zero', '0'],
  ])('throws when notificationId is %s', (_description, notificationId) => {
    const responseBody = { items: [{ notificationRenderer: { notificationId } }] };

    expect(() => notificationsParser.parseNotificationsPage(responseBody)).toThrow(/no usable send time/);
  });
});

describe('forEachNotificationListItem', () => {
  it('visits every notification and "load more" marker in order, with the list that holds it', () => {
    const responseBody = notificationsPageBody({
      notifications: [{ sentAt: SENT_AT }, { sentAt: SENT_AT + 1, isLike: true }],
      nextPageToken: 'next-page',
    });
    const list = responseBody.onResponseReceivedActions[0].appendContinuationItemsAction.continuationItems;
    const visits = [];

    notificationsParser.forEachNotificationListItem(responseBody, (listItem, parentList) => {
      visits.push({ listItem, parentList });
    });

    expect(visits).toEqual(list.map((listItem) => ({ listItem, parentList: list })));
  });

  it('passes null as the list for an item that is not inside an array', () => {
    const notification = notificationItem({ sentAt: SENT_AT });
    const parentLists = [];

    notificationsParser.forEachNotificationListItem({ wrapper: notification }, (listItem, parentList) => {
      parentLists.push(parentList);
    });

    expect(parentLists).toEqual([null]);
  });

  it('does not go inside a notification, and ignores everything else', () => {
    const notification = notificationItem({ sentAt: SENT_AT });
    notification.notificationRenderer.nested = [notificationItem({ sentAt: SENT_AT + 1 })];
    const visitedItems = [];

    notificationsParser.forEachNotificationListItem([null, 'text', 42, { other: [] }, notification], (listItem) => {
      visitedItems.push(listItem);
    });

    expect(visitedItems).toEqual([notification]);
  });
});

describe('removeLikes', () => {
  it('removes consecutive likes and keeps replies and the continuation item', () => {
    const responseBody = notificationsPageBody({
      notifications: [
        { sentAt: SENT_AT, isLike: true },
        { sentAt: SENT_AT + 1, isLike: true },
        { sentAt: SENT_AT + 2 },
        { sentAt: SENT_AT + 3, isLike: true },
      ],
      nextPageToken: 'next-page',
    });

    const removedCount = notificationsParser.removeLikes(responseBody);

    expect(removedCount).toBe(3);
    expect(responseBody.onResponseReceivedActions[0].appendContinuationItemsAction.continuationItems).toEqual([
      notificationItem({ sentAt: SENT_AT + 2 }),
      continuationItem('next-page'),
    ]);
  });

  it('removes likes at any depth, including nested arrays', () => {
    const responseBody = { level: { lists: [
      [notificationItem({ sentAt: SENT_AT, isLike: true }), notificationItem({ sentAt: SENT_AT + 1 })],
      [[notificationItem({ sentAt: SENT_AT + 2, isLike: true })]],
    ] } };

    const removedCount = notificationsParser.removeLikes(responseBody);

    expect(removedCount).toBe(2);
    expect(responseBody).toEqual({ level: { lists: [[notificationItem({ sentAt: SENT_AT + 1 })], [[]]] } });
  });

  it('leaves JSON without likes untouched and returns 0', () => {
    const responseBody = {
      contents: { videos: [{ title: 'Sample' }] },
      items: [notificationItem({ sentAt: SENT_AT })],
    };
    const original = structuredClone(responseBody);

    expect(notificationsParser.removeLikes(responseBody)).toBe(0);
    expect(responseBody).toEqual(original);
  });
});
