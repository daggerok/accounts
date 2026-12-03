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
