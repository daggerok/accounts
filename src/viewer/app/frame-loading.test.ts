/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { FRAME_START, frameLoadingLook, nextFrameLoad, readEmbedState } from './frame-loading';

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

test('the overlay: a spinner while loading, a plain note for no data or a failure, nothing once ready', () => {
  expect(frameLoadingLook('loading')).toEqual({ shown: true, spinner: true });
  expect(frameLoadingLook('empty')).toEqual({ shown: true, spinner: false });
  expect(frameLoadingLook('error')).toEqual({ shown: true, spinner: false });
  expect(frameLoadingLook('ready')).toEqual({ shown: false, spinner: false });
});
