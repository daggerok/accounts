/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { phoneOrder } from './phone-order';

const cols = (keys: string, main?: string): { key: string; main?: boolean }[] => keys.split(' ').map((key) => (key === main ? { key, main: true } : { key }));
const keys = (list: { key: string }[]): string => list.map((c) => c.key).join(' ');

test('the main number stands right after the first column, the rest keep their order', () => {
  expect(keys(phoneOrder(cols('symbol account date kind amount drip', 'amount')))).toBe('symbol amount account date kind drip');
  expect(keys(phoneOrder(cols('asset price vs10 vs200', 'vs200')))).toBe('asset vs200 price vs10');
});

test('nothing moves without a main number, or when it already stands there', () => {
  for (const list of [cols('a b c'), cols('a b c', 'a'), cols('a b c', 'b'), cols('')]) expect(phoneOrder(list)).toBe(list);
});

test('the list handed in is left as it was', () => {
  const list = cols('a b c', 'c');
  phoneOrder(list);
  expect(keys(list)).toBe('a b c');
});
