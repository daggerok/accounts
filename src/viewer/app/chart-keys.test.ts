/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { chartKey, KEY_PAN, KEY_PAN_BIG, KEY_ZOOM, typing } from './chart-keys';

const k = (key: string, mods: Partial<{ shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) =>
  chartKey({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...mods });

test('+ = and arrow up zoom in, - and arrow down zoom out', () => {
  for (const key of ['+', '=', 'ArrowUp']) expect(k(key)).toEqual({ kind: 'zoom', factor: 1 / KEY_ZOOM });
  for (const key of ['-', '_', 'ArrowDown']) expect(k(key)).toEqual({ kind: 'zoom', factor: KEY_ZOOM });
});

test('arrows pan toward the past (left) and the nearest day (right), Shift makes the step big', () => {
  expect(k('ArrowLeft')).toEqual({ kind: 'pan', share: -KEY_PAN });
  expect(k('ArrowRight')).toEqual({ kind: 'pan', share: KEY_PAN });
  expect(k('ArrowLeft', { shiftKey: true })).toEqual({ kind: 'pan', share: -KEY_PAN_BIG });
  expect(k('ArrowRight', { shiftKey: true })).toEqual({ kind: 'pan', share: KEY_PAN_BIG });
});

test('End goes to the latest day, 0 and Home reset the period', () => {
  expect(k('End')).toEqual({ kind: 'latest' });
  expect(k('0')).toEqual({ kind: 'reset' });
  expect(k('Home')).toEqual({ kind: 'reset' });
});

test('Ctrl, Cmd and Alt keep the browser meaning, other keys are not ours', () => {
  for (const mod of ['ctrlKey', 'metaKey', 'altKey'] as const) expect(k('+', { [mod]: true })).toBeNull();
  expect(k('a')).toBeNull();
  expect(k('Escape')).toBeNull();
});

test('a field takes the keys', () => {
  expect(typing({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
  expect(typing({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
  expect(typing({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
  expect(typing({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false);
  expect(typing(null)).toBe(false);
});
