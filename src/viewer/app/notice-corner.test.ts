/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asNoticeCorner, noticeOrder } from './notice-corner';

test('the corner of the popups: top right unless another one is saved', () => {
  expect(asNoticeCorner(undefined)).toBe('top-right');
  expect(asNoticeCorner('middle')).toBe('top-right');
  expect(asNoticeCorner('bottom-left')).toBe('bottom-left');
});

test('the newest popup is the one nearest its corner', () => {
  const kept = ['old', 'new'];
  expect(noticeOrder(kept, 'top-right')).toEqual(['new', 'old']);
  expect(noticeOrder(kept, 'top-left')).toEqual(['new', 'old']);
  expect(noticeOrder(kept, 'bottom-right')).toEqual(['old', 'new']);
  expect(noticeOrder(kept, 'bottom-left')).toEqual(['old', 'new']);
  // the kept list itself is never changed
  expect(kept).toEqual(['old', 'new']);
});

test('the top popups stand over the navbar, and one gutter from the top when the navbar scrolled away or folded', async () => {
  const { topNoticeSpot, sameSpot } = await import('./notice-corner');
  // a wide window, the navbar in its place 24 px from the top and the sides
  const nav = { top: 24, left: 24, right: 1256, width: 1232 };
  expect(topNoticeSpot(nav, 1280, 0, 24, 'top-right')).toEqual({ top: 24, side: 24, width: 416 });
  expect(topNoticeSpot(nav, 1280, 0, 24, 'top-left')).toEqual({ top: 24, side: 24, width: 416 });
  // the script update message under the navbar: the popups start below it
  expect(topNoticeSpot(nav, 1280, 90, 24, 'top-right').top).toBe(114);
  // a phone's Summary scrolled: the navbar is above the window, the popups stay one gutter from its top
  const phone = { top: -300, left: 16, right: 374, width: 358 };
  expect(topNoticeSpot(phone, 390, 0, 16, 'top-right')).toEqual({ top: 16, side: 16, width: 358 });
  // half scrolled with the message: whatever of it still shows is not covered
  expect(topNoticeSpot({ ...phone, top: -40 }, 390, 120, 16, 'top-right').top).toBe(80);
  // a phone's Positions folds the navbar to no height at the top: the gutter
  expect(topNoticeSpot({ top: 0, left: 16, right: 374, width: 358 }, 390, 0, 16, 'top-right').top).toBe(16);
  // a navbar not drawn: the window less its gutters
  expect(topNoticeSpot({ top: 0, left: 0, right: 0, width: 0 }, 390, 0, 16, 'top-left')).toEqual({ top: 16, side: 16, width: 358 });
  expect(sameSpot(null, { top: 1, side: 2, width: 3 })).toBe(false);
  expect(sameSpot({ top: 1, side: 2, width: 3 }, { top: 1, side: 2, width: 3 })).toBe(true);
});
