/// <reference types="bun" />
/// <reference lib="esnext" />
// PR 3 of plan personal-perf-columns (section 9, test T18): the TR cells of the periods take their start price from the
// stored daily closes (shared/closes.ts) only when those closes agree with the owner's own buy prices. Made-up rows
// only (ticker DEMO, class share DEMB, account A), today 2026-12-14
import { expect, test } from 'bun:test';
import type { Txn } from '../../shared/transactions';
import type { Position } from '../../shared/model';
import { packCloses, type ClosesStore } from '../../shared/closes';
import { TR_PERIODS, closesTrusted, trBaseDay, trCloseOn, trIndex, trSeries, tradingDayBack, trustedClose, withTr } from './total-return';

const today = '2026-12-14';
const tx = (p: Partial<Txn>): Txn => ({ account: 'A', date: '', mnemonic: '', cat: '', sub: '', dir: '', symbol: 'DEMO', qty: 0, net: 0, desc: '', cancelled: false, ...p });
const buy = (date: string, qty: number, price: number, symbol = 'DEMO'): Txn => tx({ symbol, date, cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty, net: -qty * price, price });
const split = (date: string, qty: number): Txn => tx({ date, cat: 'CA', sub: 'SP', mnemonic: 'SPL', qty });
const series = (bars: Array<[string, number]>) => packCloses(bars.map(([date, close]) => ({ date, close })))!;
const store = (symbols: ClosesStore['symbols']): ClosesStore => ({ version: 1, at: '2026-12-14T12:00:00Z', symbols, asked: {} });

// three buys at 100, 50 and 80 on three Mondays
const BUYS = [buy('2026-03-02', 1, 100), buy('2026-03-09', 2, 50), buy('2026-03-16', 1, 80)];
const NEAR = series([['2026-03-02', 101], ['2026-03-09', 50.5], ['2026-03-16', 79]]);
const HALF = series([['2026-03-02', 50.5], ['2026-03-09', 25.25], ['2026-03-16', 39.5]]);

test('T18: closes within 3% of the buy prices are trusted, halved ones are not, two buys are too few to judge', () => {
  expect(closesTrusted(BUYS, NEAR)).toBe(true);
  expect(closesTrusted(BUYS, HALF)).toBe(false);
  expect(closesTrusted(BUYS.slice(0, 2), HALF)).toBe(true);
});

test('T18a: the median decides: one buy far off among three close ones keeps the closes; no rows at all is too few', () => {
  const oneOff = series([['2026-03-02', 101], ['2026-03-09', 25], ['2026-03-16', 79]]);
  expect(closesTrusted(BUYS, oneOff)).toBe(true);
  expect(closesTrusted(undefined, HALF)).toBe(true);
});

test('T18b: only buys after the last split count, and only on a day with a bar of its own', () => {
  // the halved closes are what a 2-for-1 split adjusted history looks like: buys before the split do not judge it
  expect(closesTrusted([...BUYS, split('2026-04-01', 4)], HALF)).toBe(true);
  // a buy on a day with no bar (a Saturday) is not compared: 2 left, too few
  const sat = [BUYS[0]!, BUYS[1]!, buy('2026-03-21', 1, 80)];
  expect(closesTrusted(sat, HALF)).toBe(true);
});

test('T18c: a ticker\'s ledger that starts with the rows of a merged security judges by its own rows only', () => {
  const old = [1, 2, 3].map((i) => tx({ symbol: '', cusip: '000000000', date: `2026-01-0${i + 4}`, cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty: 1, net: -10, price: 10 }));
  const own = BUYS;
  const c = series([['2026-01-05', 100], ['2026-01-06', 100], ['2026-01-07', 100], ['2026-03-02', 101], ['2026-03-09', 50.5], ['2026-03-16', 79]]);
  expect(closesTrusted(old.concat(own), c, 'DEMO')).toBe(true);
  expect(closesTrusted(old, c, '#000000000')).toBe(false);
});

test('trustedClose: the close of the day or the last one before it, under the ticker or its class-share spelling', () => {
  const s = store({ DEMO: NEAR, 'DEM-B': series([['2026-03-02', 20]]) });
  const index = trIndex(BUYS);
  expect(trustedClose(s, index, 'DEMO', '2026-03-09')).toBe(50.5);
  expect(trustedClose(s, index, 'DEMO*', '2026-03-14')).toBe(50.5);
  expect(trustedClose(s, index, 'DEMO', '2026-03-01')).toBeNull();
  expect(trustedClose(s, index, 'DEMB', '2026-03-03')).toBe(20);
  expect(trSeries(s, 'DEMB')).toBe(s.symbols['DEM-B']);
  expect(trustedClose(null, index, 'DEMO', '2026-03-09')).toBeNull();
  expect(trustedClose(store({ DEMO: HALF }), index, 'DEMO', '2026-03-09')).toBeNull();
});

test('the TR cells of the periods with the stored closes: a start value from the close of the base day', () => {
  // DEMO bought 2026-03-02 (10 shares at 100), worth 1200 now; the base day of 1M on 2026-12-14 is 2026-11-14, a
  // Saturday: its start price is the close of Friday 2026-11-13
  const rows = [buy('2026-03-02', 10, 100), buy('2026-03-09', 1, 100), buy('2026-03-16', 1, 100)];
  const closes = store({ DEMO: series([['2026-03-02', 100], ['2026-03-09', 101], ['2026-03-16', 99], ['2026-11-13', 110]]) });
  const index = trIndex(rows);
  const p = { account: 'A', kind: 'position', symbol: 'DEMO', description: 'DEMO FUND', quantity: 12, currentValue: 1440, fields: {} } as unknown as Position;
  const [out] = withTr([p], index, () => new Set(['A']), TR_PERIODS, today, trCloseOn(closes, index));
  expect(trBaseDay('1M', today)).toBe('2026-11-14');
  const m1 = out!.tr!['1M']!;
  // 12 x 110 = 1320 at the start, worth 1440 now: +120 over 1320
  expect([m1.why, m1.clamped, m1.from, m1.usd, m1.base, m1.held]).toEqual(['ok', false, '2026-11-14', 120, 1320, { shares: 12, close: 110 }]);
  expect(m1.pct!).toBeCloseTo(9.0909, 3);
  // 1Y starts before the first buy: the same number as All
  expect([out!.tr!['1Y']!.usd, out!.tr!['1Y']!.clamped, out!.tr!['1Y']!.held]).toEqual([out!.tr!.All!.usd, true, undefined]);
  // WTD: no close stored for 2026-12-13 or the 7 days before it
  expect([out!.tr!.WTD!.why, out!.tr!.WTD!.day]).toEqual(['noClose', '2026-12-13']);
});

test('closes that disagree with the buy prices: no start value, and the cell says why (untrusted, not noClose)', () => {
  const index = trIndex(BUYS);
  const closeOf = trCloseOn(store({ DEMO: series([['2026-03-02', 50.5], ['2026-03-09', 25.25], ['2026-03-16', 39.5], ['2026-11-13', 40]]) }), index);
  expect(closeOf.trusted?.('DEMO')).toBe(false);
  expect(closeOf.trusted?.('DEMX')).toBe(true);
  const p = { account: 'A', kind: 'position', symbol: 'DEMO', description: 'DEMO FUND', quantity: 4, currentValue: 360, fields: {} } as unknown as Position;
  const [out] = withTr([p], index, () => new Set(['A']), ['1M', 'All'], today, closeOf);
  expect([out!.tr!['1M']!.why, out!.tr!['1M']!.day, out!.tr!['1M']!.usd]).toEqual(['untrusted', '2026-11-14', null]);
  // All needs no close: 360 - 280 = +80
  expect([out!.tr!.All!.why, out!.tr!.All!.usd]).toEqual(['ok', 80]);
});

test('2D and 3D count trading days: weekends out, a weekday without a bar of SPY was a holiday, the last weekday may have none yet', () => {
  const bars = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28'].map((date) => ({ date, close: 100 }));
  const spy = packCloses(bars)!;
  expect(tradingDayBack('2026-12-29', 2, spy)).toBe('2026-12-24'); // Tuesday and Monday; Friday 25 was closed
  expect(tradingDayBack('2026-12-29', 3, spy)).toBe('2026-12-23');
  expect(tradingDayBack('2026-12-27', 2, spy)).toBe('2026-12-22'); // a Sunday after the holiday: Thursday is the last one
  expect(tradingDayBack('2026-12-15', 2)).toBe('2026-12-11');
  expect(trBaseDay('2D', '2026-12-29', spy)).toBe('2026-12-24');
  expect(trBaseDay('2W', '2026-12-29')).toBe('2026-12-15');
});

test('2D needs the close of its very base day: an older one is a longer period, so there is no number and the day is named', () => {
  const p: Position = { account: 'A', kind: 'position', symbol: 'AAAA', description: 'Demo', fields: {}, quantity: 10, currentValue: 1100 };
  const buy: Txn = { account: 'A', date: '2026-01-05', symbol: 'AAAA', cat: 'TR', sub: 'BY', mnemonic: 'BOT', dir: '', desc: '', cancelled: false, qty: 10, net: -900, price: 90 };
  const run = (dates: string[]) => {
    const store = { version: 1 as const, at: 't', asked: {}, symbols: { AAAA: packCloses(dates.map((date) => ({ date, close: 100 })))! } };
    const index = trIndex([buy]);
    return withTr([p], index, () => new Set(['A']), ['2D', '1W'], '2026-12-15', trCloseOn(store, index))[0]!.tr!;
  };
  expect(run(['2026-12-08', '2026-12-11'])['2D']).toMatchObject({ why: 'ok', usd: 100, pct: 10, from: '2026-12-11' });
  expect(run(['2026-12-08'])['2D']).toMatchObject({ why: 'noClose', usd: null, day: '2026-12-11' });
  expect(run(['2026-12-07'])['1W']).toMatchObject({ why: 'ok', usd: 100 });
});
