/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { FRAME_START, firstReadWaits, frameLoadingLook, nextFrameLoad, readEmbedGo, readEmbedState } from './frame-loading';

const SITE = 'https://example.github.io';

test('a Stocks embed message counts only from the Stocks site, for the ticker asked, with a known state', () => {
  expect(readEmbedState({ source: 'stocks-embed', ticker: 'BRK-B', state: 'ready' }, SITE, 'brk-b', SITE)).toBe('ready');
  expect(readEmbedState({ source: 'stocks-embed', ticker: 'ZZZQ', state: 'empty' }, SITE, 'ZZZQ', SITE)).toBe('empty');
  // another origin, another ticker (a company opened inside the page), another source or state: nothing
  expect(readEmbedState({ source: 'stocks-embed', ticker: 'KO', state: 'ready' }, 'https://other.example', 'KO', SITE)).toBeNull();
  expect(readEmbedState({ source: 'stocks-embed', ticker: 'PEP', state: 'ready' }, SITE, 'KO', SITE)).toBeNull();
  expect(readEmbedState({ source: 'fundamentals', ticker: 'KO', state: 'ready' }, SITE, 'KO', SITE)).toBeNull();
  expect(readEmbedState({ source: 'stocks-embed', ticker: 'KO', state: 'done' }, SITE, 'KO', SITE)).toBeNull();
  expect(readEmbedState('stocks-embed', SITE, 'KO', SITE)).toBeNull();
  expect(readEmbedState(null, SITE, 'KO', SITE)).toBeNull();
});

test('the spinner stays until a message says ready; a silent frame loses it after the fallback, a frame that spoke never does', () => {
  const loading = nextFrameLoad(FRAME_START, { kind: 'message', state: 'loading' });
  expect(loading).toEqual({ state: 'loading', heard: true });
  // still loading after the fallback: the page said it is busy, so the spinner stays
  expect(nextFrameLoad(loading, { kind: 'fallback' })).toEqual(loading);
  expect(nextFrameLoad(loading, { kind: 'message', state: 'ready' })).toEqual({ state: 'ready', heard: true });
  // an older Stocks build says nothing: the spinner goes away after the fallback
  expect(nextFrameLoad(FRAME_START, { kind: 'fallback' })).toEqual({ state: 'ready', heard: false });
  // no data or a failure stays as it is; a new page (theme, language) starts over
  const empty = nextFrameLoad(FRAME_START, { kind: 'message', state: 'empty' });
  expect(nextFrameLoad(empty, { kind: 'fallback' })).toEqual(empty);
  expect(nextFrameLoad(empty, { kind: 'reset' })).toEqual(FRAME_START);
});

test('the overlay: the spinner alone while loading (its words for a screen reader), a plain note for no data or a failure, nothing once ready', () => {
  expect(frameLoadingLook('loading')).toEqual({ shown: true, spinner: true, words: false });
  expect(frameLoadingLook('empty')).toEqual({ shown: true, spinner: false, words: true });
  expect(frameLoadingLook('error')).toEqual({ shown: true, spinner: false, words: true });
  expect(frameLoadingLook('ready')).toEqual({ shown: false, spinner: false, words: false });
});

test('a Stocks embed asks for the chart only from the Stocks site, for the ticker asked, with a known way back', () => {
  const PAGES = 'https://daggerok.github.io';
  const go = (over: Record<string, unknown>) => ({ source: 'stocks-embed', ticker: 'zzzq', go: 'chart', from: 'bottom', ...over });
  expect(readEmbedGo(go({}), PAGES, 'ZZZQ', PAGES)).toBe('bottom');
  expect(readEmbedGo(go({ from: 'top' }), PAGES, 'ZZZQ', PAGES)).toBe('top');
  expect(readEmbedGo(go({ from: 'tab' }), PAGES, 'ZZZQ', PAGES)).toBe('tab');
  expect(readEmbedGo(go({}), 'https://evil.example', 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedGo(go({ ticker: 'QQQZ' }), PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedGo(go({ from: 'side' }), PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedGo(go({ go: 'page' }), PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedGo(null, PAGES, 'ZZZQ', PAGES)).toBeNull();
  // a state message is no way back, and a way back is no state
  expect(readEmbedGo({ source: 'stocks-embed', ticker: 'ZZZQ', state: 'ready' }, PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedState(go({}), PAGES, 'ZZZQ', PAGES)).toBeNull();
});

test('a tabs message of the Stocks embed is neither a state nor a way back to the chart', () => {
  const PAGES = 'https://daggerok.github.io';
  const tabs = { source: 'stocks-embed', ticker: 'ZZZQ', name: 'Made Up Markets, Inc.', tabs: [{ id: 'income', label: 'Income Statement' }, { id: 'dcf', label: 'DCF' }], active: 'dcf', hosted: false };
  expect(readEmbedState(tabs, PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedGo(tabs, PAGES, 'ZZZQ', PAGES)).toBeNull();
});

test('firstReadWaits: only while the read runs with nothing to draw, never on the notifications map', () => {
  expect(firstReadWaits(true, false, 'tab')).toBe(true);
  expect(firstReadWaits(false, false, 'tab')).toBe(false);
  expect(firstReadWaits(true, true, 'tab')).toBe(false);
  expect(firstReadWaits(true, false, 'notices')).toBe(false);
});
