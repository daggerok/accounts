/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { motionOf } from './number-motion';

test('money counts from the old number to the new one, keeping commas, decimals and the dollar sign', () => {
  const m = motionOf('$1,000.00', '$2,000.00')!;
  expect(m.at(0)).toBe('$1,000.00');
  expect(m.at(1)).toBe('$2,000.00');
  const mid = m.at(0.5);
  expect(mid).toMatch(/^\$1,\d{3}\.\d{2}$/);
  expect(m.dir).toBe('up');
});

test('a gain with its percent: every number counts, the signs follow the value', () => {
  const m = motionOf('+$10.00 (+1.00%)', '-$10.00 (-1.00%)')!;
  expect(m.dir).toBe('down');
  expect(m.at(1)).toBe('-$10.00 (-1.00%)');
  // the way through zero shows the plus while it is not negative
  expect(m.at(0.1)).toMatch(/^\+\$\d+\.\d{2} \(\+\d\.\d{2}%\)$/);
  expect(m.at(0.9)).toMatch(/^-\$\d+\.\d{2} \(-\d\.\d{2}%\)$/);
});

test('a beta and a count of days keep their words', () => {
  expect(motionOf('1.36β', '1.40β')!.at(0.5)).toMatch(/^1\.\d{2}β$/);
});

test('another shape, a unit switch, a date, a version and an equal text are not counted', () => {
  expect(motionOf('$2,909.97', '+3.84%')).toBeNull();
  expect(motionOf('--', '$5.00')).toBeNull();
  expect(motionOf('$5.00', '--')).toBeNull();
  expect(motionOf('2026-12-18', '2026-12-19')).toBeNull();
  expect(motionOf('0.1.146', '0.1.147')).toBeNull();
  expect(motionOf('$5.00', '$5.00')).toBeNull();
  expect(motionOf('3 accounts', '4 accounts')).toBeNull();
  expect(motionOf('$5.00 (1%)', '$6.00')).toBeNull();
});

test('a minus that rounds to zero is written without a sign', () => {
  const m = motionOf('-$0.01', '$0.01')!;
  expect(m.at(0.206)).toBe('$0.00');
});

test('a whole number counts only in a number cell, and only when it is one number and nothing else', () => {
  expect(motionOf('10', '12')).toBeNull();
  const m = motionOf('1,000', '1,250', true)!;
  expect(m.dir).toBe('up');
  expect(m.at(1)).toBe('1,250');
  expect(m.at(0.5)).toMatch(/^1,\d{3}$/);
  // a date or a name with digits in a number cell stays put
  expect(motionOf('Dec 18, 2026', 'Dec 19, 2026', true)).toBeNull();
  expect(motionOf('AB 10', 'AB 12', true)).toBeNull();
});
