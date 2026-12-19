/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Txn } from './transactions';
import { tradeChips, tradeKey, tradeOf, tradedOn } from './trades-today';

// made-up rows: accounts X00001111 and X00002222, tickers AAAA, BBBB, CCCC
const row = (o: Partial<Txn> & { account: string; symbol: string; mnemonic: string; qty: number }): Txn => ({ date: '2026-12-18', cat: '', sub: '', dir: '', net: 0, desc: '', cancelled: false, ...o });
const ROWS: Txn[] = [
  row({ account: 'X00001111', symbol: 'AAAA', mnemonic: 'BOT', qty: 0.3, price: 10 }),
  row({ account: 'X00001111', symbol: 'AAAA', mnemonic: 'BOT', qty: 0.2, price: 11 }),
  row({ account: 'X00001111', symbol: 'BBBB', mnemonic: 'SLD', qty: -0.2, price: 20 }),
  row({ account: 'X00001111', symbol: 'CCCC', mnemonic: 'BOT', qty: 1, price: 5 }),
  row({ account: 'X00001111', symbol: 'CCCC', mnemonic: 'SLD', qty: -1, price: 6 }),
  row({ account: 'X00002222', symbol: 'AAAA', mnemonic: 'BOT', qty: 1, price: 12 }),
  row({ account: 'X00002222', symbol: 'BBBB', mnemonic: 'BOT', qty: 5, date: '2026-12-17' }), // another day
  row({ account: 'X00002222', symbol: 'CCCC', mnemonic: 'BOT', qty: 5, cancelled: true }), // cancelled
  row({ account: 'X00002222', symbol: 'CCCC', mnemonic: 'DIV', qty: 0 }), // not a trade
];

test('pairs of account and symbol with a buy or a sale on the day, shares summed per side', () => {
  const m = tradedOn(ROWS, '2026-12-18');
  expect(Array.from(m.keys()).sort()).toEqual(['X00001111|AAAA', 'X00001111|BBBB', 'X00001111|CCCC', 'X00002222|AAAA']);
  expect(m.get(tradeKey('X00001111', 'AAAA'))).toEqual({ bought: 0.5, sold: 0, price: 11, last: 'B' });
  expect(m.get(tradeKey('X00001111', 'BBBB'))).toEqual({ bought: 0, sold: 0.2, price: 20, last: 'S' });
  expect(m.get(tradeKey('X00001111', 'CCCC'))).toEqual({ bought: 1, sold: 1, price: 6, last: 'S' });
});

test('another day, a cancelled row and a dividend count for nothing; a mark after the ticker is ignored', () => {
  expect(tradedOn(ROWS, '2026-12-17').size).toBe(1);
  expect(tradedOn(ROWS, '2026-12-19').size).toBe(0);
  expect(tradedOn([row({ account: 'X00001111', symbol: 'AAAA*', mnemonic: 'BOT', qty: 1 })], '2026-12-18').has('X00001111|AAAA')).toBe(true);
});

test('a row of an account, and a merged line summed over the accounts it stands for', () => {
  const m = tradedOn(ROWS, '2026-12-18');
  expect(tradeOf(m, { account: 'X00002222', symbol: 'BBBB' })).toBeNull();
  expect(tradeOf(m, { account: 'X00001111', symbol: 'AAAA' })).toEqual({ bought: 0.5, sold: 0, price: 11, last: 'B' });
  expect(tradeOf(m, { account: '', symbol: 'AAAA', accounts: ['X00001111', 'X00002222'] })?.bought).toBe(1.5);
  expect(tradeOf(m, { account: '', symbol: 'AAAA', accounts: ['X00002222'] })?.bought).toBe(1);
  expect(tradeOf(m, { account: '', symbol: 'BBBB', accounts: ['X00002222'] })).toBeNull();
  expect(tradeOf(new Map(), { account: 'X00001111', symbol: 'AAAA' })).toBeNull();
});

test('chips: B with plus, S with minus, both when both happened', () => {
  expect(tradeChips({ bought: 0.5, sold: 0, price: null, last: 'B' })).toEqual([{ side: 'B', shares: 0.5 }]);
  expect(tradeChips({ bought: 0, sold: 0.2, price: null, last: 'S' })).toEqual([{ side: 'S', shares: -0.2 }]);
  expect(tradeChips({ bought: 1, sold: 1, price: null, last: 'S' }).map((c) => c.side)).toEqual(['B', 'S']);
});
