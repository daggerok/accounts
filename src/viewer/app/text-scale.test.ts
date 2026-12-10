/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { DEFAULT_SCALE, SCALE_STEPS, applyTextScale, parseScale, saveTextScale, snapScale, stepScale, textScale } from './text-scale';

test('steps: nearest step, one up or down, stops at the ends', () => {
  expect(snapScale(1.07)).toBe(1.1);
  expect(snapScale(9)).toBe(1.5);
  expect(stepScale(1, 1)).toBe(1.1);
  expect(stepScale(1, -1)).toBe(0.9);
  expect(stepScale(SCALE_STEPS[0]!, -1)).toBe(0.8);
  expect(stepScale(1.5, 1)).toBe(1.5);
});

test('a stored text: junk, zero and nothing give 100%, a number snaps to a step', () => {
  expect(parseScale(null)).toBe(DEFAULT_SCALE);
  expect(parseScale('abc')).toBe(DEFAULT_SCALE);
  expect(parseScale('0')).toBe(DEFAULT_SCALE);
  expect(parseScale('1.26')).toBe(1.25);
});

test('saving keeps the step under the accounts. prefix', () => {
  const kept: Record<string, string> = {};
  saveTextScale(1.24, { setItem: (k, v) => { kept[k] = v; } });
  expect(kept).toEqual({ 'accounts.textScale': '1.25' });
  expect(textScale.get()).toBe(1.25);
});

test('the root font size: a step is a % of the root, 100% leaves it to the stylesheet', () => {
  const root = { style: { fontSize: '' } };
  applyTextScale(1.25, root);
  expect(root.style.fontSize).toBe('125%');
  applyTextScale(1, root);
  expect(root.style.fontSize).toBe('');
});
