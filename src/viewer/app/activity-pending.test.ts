/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { pendingCents } from './activity-pending';

test('pending money is summed in cents: 0.10 + 0.20 is 0.30, paid lines are left out', () => {
  expect(pendingCents([{ pending: true, amount: 0.1 }, { pending: true, amount: 0.2 }, { pending: false, amount: 5 }])).toBe(30);
  expect(pendingCents([])).toBe(0);
});
