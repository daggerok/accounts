/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { KEYS_ATTR, chipActivates, finePointer, openingFocus, chipStep, keysAfter, rovingEnabled, rovingIndex, trackKeys, trapIndex } from './focus';

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

test('Tab and Shift+Tab wrap around inside a window and bring an outside focus in', () => {
  expect(trapIndex(3, 2, false)).toBe(0);
  expect(trapIndex(3, 0, true)).toBe(2);
  expect(trapIndex(3, 1, false)).toBeNull();
  expect(trapIndex(3, 1, true)).toBeNull();
  expect(trapIndex(3, -1, false)).toBe(0);
  expect(trapIndex(3, -1, true)).toBe(2);
  expect(trapIndex(1, 0, false)).toBe(0);
  expect(trapIndex(0, -1, false)).toBeNull();
});

test('the arrow keys step through the tabs and wrap, Home and End jump', () => {
  expect(rovingIndex(2, 0, 'ArrowRight')).toBe(1);
  expect(rovingIndex(2, 1, 'ArrowRight')).toBe(0);
  expect(rovingIndex(2, 0, 'ArrowLeft')).toBe(1);
  expect(rovingIndex(3, 1, 'Home')).toBe(0);
  expect(rovingIndex(3, 1, 'End')).toBe(2);
  expect(rovingIndex(3, 1, 'ArrowDown')).toBeNull();
});

test('Enter and Space press a chip only when they come to the chip itself', () => {
  expect(chipActivates('Enter', true)).toBe(true);
  expect(chipActivates(' ', true)).toBe(true);
  expect(chipActivates('Enter', false)).toBe(false);
  expect(chipActivates(' ', false)).toBe(false);
  expect(chipActivates('a', true)).toBe(false);
});

test('Alt+Left and Alt+Right move a chip only with Alt alone and only when they come to the chip itself', () => {
  expect(chipStep('ArrowLeft', true, true)).toBe(-1);
  expect(chipStep('ArrowRight', true, true)).toBe(1);
  expect(chipStep('ArrowRight', false, true)).toBeNull();
  expect(chipStep('ArrowRight', true, false)).toBeNull();
  expect(chipStep('ArrowUp', true, true)).toBeNull();
  expect(chipStep('Enter', true, true)).toBeNull();
});

test('the focus ring is on after Tab or an arrow along tabs or menu items, off after a pointer press, kept by other keys', () => {
  expect(keysAfter(false, { key: 'Tab', role: null })).toBe(true);
  expect(keysAfter(true, { pointer: true })).toBe(false);
  expect(keysAfter(false, { key: 'ArrowRight', role: 'tab' })).toBe(true);
  expect(keysAfter(false, { key: 'ArrowDown', role: 'menuitem' })).toBe(true);
  // ⤢ clicked, then Esc: still no ring when the focus goes back to ⤢
  expect(keysAfter(false, { key: 'Escape', role: null })).toBe(false);
  expect(keysAfter(true, { key: 'Escape', role: null })).toBe(true);
  // an arrow that scrolls the page or moves the caret in a field is not a step between controls
  expect(keysAfter(false, { key: 'ArrowDown', role: null })).toBe(false);
  expect(keysAfter(false, { key: 'Enter', role: 'button' })).toBe(false);
  expect(keysAfter(false, { key: ' ', role: 'button' })).toBe(false);
});

test('trackKeys marks <html> while the keys walk the page and stops when asked', () => {
  const root = document.documentElement;
  root.removeAttribute(KEYS_ATTR);
  const stop = trackKeys(document);
  const button = document.createElement('button');
  document.body.appendChild(button);
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  expect(root.hasAttribute(KEYS_ATTR)).toBe(true);
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(root.hasAttribute(KEYS_ATTR)).toBe(true);
  button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(root.hasAttribute(KEYS_ATTR)).toBe(false);
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(root.hasAttribute(KEYS_ATTR)).toBe(false);
  stop();
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  expect(root.hasAttribute(KEYS_ATTR)).toBe(false);
  button.remove();
});

test('rovingEnabled steps over pills that are off, wraps, Home and End land on one that is on', () => {
  const on = [true, false, true, true, false];
  expect(rovingEnabled(on, 0, 'ArrowRight')).toBe(2);
  expect(rovingEnabled(on, 3, 'ArrowRight')).toBe(0);
  expect(rovingEnabled(on, 0, 'ArrowLeft')).toBe(3);
  expect(rovingEnabled(on, 2, 'ArrowLeft')).toBe(0);
  expect(rovingEnabled([false, true, true, false], 1, 'Home')).toBe(1);
  expect(rovingEnabled([false, true, true, false], 1, 'End')).toBe(2);
  expect(rovingEnabled([false, false], 0, 'ArrowRight')).toBeNull();
  expect(rovingEnabled(on, 0, 'a')).toBeNull();
  expect(rovingEnabled([], 0, 'ArrowRight')).toBeNull();
});

test('a window puts the cursor into its search field only on a fine pointer, else on the fallback', () => {
  document.body.innerHTML = '<div id="w"><input id="s" data-s><button id="x"></button></div>';
  const w = document.getElementById('w')!;
  const x = document.getElementById('x')!;
  expect(openingFocus(w, '[data-s]', true, x)?.id).toBe('s');
  expect(openingFocus(w, '[data-s]', false, x)?.id).toBe('x');
  expect(openingFocus(w, undefined, true, x)?.id).toBe('x');
  expect(openingFocus(w, '[data-none]', true, x)?.id).toBe('x');
  const mm = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: q === '(pointer: fine)' })) as typeof window.matchMedia;
  expect(finePointer()).toBe(true);
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  expect(finePointer()).toBe(false);
  window.matchMedia = mm;
});
