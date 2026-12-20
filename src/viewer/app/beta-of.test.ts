/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { withBeta } from './beta-of';

const pos = (symbol: string): Position => ({ kind: 'position', symbol } as Position);

test('withBeta puts the beta on the rows that have one; the same array without betas or a change', () => {
  const ps = [pos('AAA'), pos('BBB')];
  const betas = { AAA: { beta: 0.5, source: 'stock5y' as const, asOf: 'x' } };
  expect(withBeta(ps, undefined)).toBe(ps);
  const out = withBeta(ps, betas);
  expect(out[0]!.beta).toBe(0.5);
  expect(out[1]!.beta).toBeUndefined();
  expect(withBeta(out, betas)).toBe(out);
  expect(withBeta(out, {})[0]!.beta).toBeUndefined();
});
