/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { gainLossParts } from './gain-loss-parts';

test('gainLossParts: the sorted unit goes last, % last by default', () => {
  expect(gainLossParts(12.3, 1.25)).toEqual(['+$12.30', '(+1.25%)']);
  expect(gainLossParts(12.3, 1.25, 'pct')).toEqual(['+$12.30', '(+1.25%)']);
  expect(gainLossParts(-4, -0.5, 'usd')).toEqual(['(-0.50%)', '-$4.00']);
  expect(gainLossParts(undefined, null)).toEqual(['--', '(--)']);
});
