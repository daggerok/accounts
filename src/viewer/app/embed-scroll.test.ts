/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The page's scroll as the Fundamentals window reads it (app/embed-scroll.ts): only from the Stocks origin, for the window's
// ticker, with sane numbers; a message of another company inside the frame is 'away'
import { expect, test } from 'bun:test';
import { hostScroll, readEmbedScroll, samePage } from './embed-scroll';

const PAGES = 'https://daggerok.github.io';
const msg = (over: Record<string, unknown>): Record<string, unknown> => ({ source: 'stocks-embed', ticker: 'ZZZQ', scroll: { top: 12.4, height: 4000, clientHeight: 800 }, ...over });

test('a scroll message of the own ticker from the Stocks origin is read in whole px', () => {
  expect(readEmbedScroll(msg({}), PAGES, 'zzzq', PAGES)).toEqual({ top: 12, height: 4000, clientHeight: 800 });
});

test('another origin, another source, a message without a scroll and null are nothing', () => {
  expect(readEmbedScroll(msg({}), 'https://evil.example', 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedScroll(msg({ source: 'other' }), PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedScroll({ source: 'stocks-embed', ticker: 'ZZZQ', state: 'ready' }, PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedScroll(null, PAGES, 'ZZZQ', PAGES)).toBeNull();
});

test('a message of another ticker is away', () => {
  expect(readEmbedScroll({ source: 'stocks-embed', ticker: 'QQQZ', tabs: [], hosted: false }, PAGES, 'ZZZQ', PAGES)).toBe('away');
});

test('bad numbers are nothing', () => {
  const bad: unknown[] = [
    { top: -1, height: 4000, clientHeight: 800 },
    { top: 'x', height: 4000, clientHeight: 800 },
    { top: NaN, height: 4000, clientHeight: 800 },
    { top: 0, height: 4000, clientHeight: 0 },
    { top: 0, height: 1e9, clientHeight: 800 },
    5,
  ];
  for (const scroll of bad) expect(readEmbedScroll(msg({ scroll }), PAGES, 'ZZZQ', PAGES)).toBeNull();
});

test('the word to the page and the same-scroll check', () => {
  expect(hostScroll('zzzq', 1200.6)).toEqual({ source: 'stocks-host', ticker: 'ZZZQ', scroll: 1201 });
  expect(hostScroll('a', -5).scroll).toBe(0);
  expect(samePage({ top: 1, height: 2, clientHeight: 3 }, { top: 1, height: 2, clientHeight: 3 })).toBe(true);
  expect(samePage(null, null)).toBe(true);
  expect(samePage({ top: 1, height: 2, clientHeight: 3 }, { top: 2, height: 2, clientHeight: 3 })).toBe(false);
  expect(samePage(null, { top: 0, height: 1, clientHeight: 1 })).toBe(false);
});
