/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { RANGE_WINDOWS, cleanRanges, parseRangesFeed, pickRanges, prevCloseOf, priceRanges, rangeStart, rangeTickers, splitGuard, windowRange, type DailyBar, type RangeWindow, type SymbolRanges } from './price-ranges';

// The shared test vector of the workspace pattern price-ranges-feed (agentic .claude/docs/patterns/price-ranges-feed/
// vector.json), copied here as it is: the repo cannot read the workspace in CI. The Stocks app and the ETF brands carry the
// same copy; a change of the rules changes the vector first, then every copy. Made-up symbols and closes
const RANGE_START: Array<{ lastDate: string; window: RangeWindow; start: string }> = [
  { lastDate: '2026-10-31', window: '1W', start: '2026-10-24' },
  { lastDate: '2026-03-01', window: '1W', start: '2026-02-22' },
  { lastDate: '2026-10-31', window: '1M', start: '2026-09-30' },
  { lastDate: '2028-03-31', window: '1M', start: '2028-02-29' },
  { lastDate: '2026-05-31', window: '1Q', start: '2026-02-28' },
  { lastDate: '2026-10-31', window: '6M', start: '2026-04-30' },
  { lastDate: '2024-02-29', window: '1Y', start: '2023-02-28' },
  { lastDate: '2026-01-15', window: '2Y', start: '2024-01-15' },
  { lastDate: '2026-10-31', window: '3Y', start: '2023-10-31' },
  { lastDate: '2026-10-31', window: '5Y', start: '2021-10-31' },
  { lastDate: '2024-02-29', window: '10Y', start: '2014-02-28' },
];
const CASES: Array<{ name: string; symbol: string; bars: DailyBar[]; expected: Omit<SymbolRanges, 'source'> | null }> = [
  {
    name: 'full: month-end last bar, every window start day holds a bar, the bar the day before each start is outside, closes rounded to 4 decimals',
    symbol: 'AAAA',
    bars: [{ date: '2015-06-01', close: 12 }, { date: '2016-03-15', close: 6 }, { date: '2016-10-31', close: 7.75 }, { date: '2017-08-10', close: 14.2 }, { date: '2018-12-24', close: 11.1 }, { date: '2019-07-01', close: 18.4 }, { date: '2020-03-23', close: 9.8 }, { date: '2021-10-29', close: 60 }, { date: '2021-11-01', close: 24.6 }, { date: '2022-06-16', close: 52.5 }, { date: '2023-10-27', close: 19.9 }, { date: '2023-11-01', close: 22 }, { date: '2024-07-16', close: 38.12346 }, { date: '2024-10-31', close: 30 }, { date: '2025-04-08', close: 26.43333 }, { date: '2025-10-30', close: 33.1 }, { date: '2025-10-31', close: 34.5 }, { date: '2026-01-20', close: 41 }, { date: '2026-04-29', close: 39 }, { date: '2026-04-30', close: 40.24996 }, { date: '2026-06-12', close: 44.8 }, { date: '2026-07-30', close: 43 }, { date: '2026-07-31', close: 45.1 }, { date: '2026-08-21', close: 47.65 }, { date: '2026-09-29', close: 42 }, { date: '2026-09-30', close: 42.5 }, { date: '2026-10-15', close: 46.3 }, { date: '2026-10-23', close: 44.9 }, { date: '2026-10-24', close: 45.4 }, { date: '2026-10-28', close: 46.95004 }, { date: '2026-10-30', close: 45.8 }, { date: '2026-10-31', close: 46.2 }],
    expected: { asOf: '2026-10-31', close: 46.2, since: '2015-06-01', low: [45.4, 42.5, 42, 40.25, 34.5, 26.4333, 22, 19.9, 7.75], high: [46.95, 46.95, 47.65, 47.65, 47.65, 47.65, 47.65, 52.5, 60] },
  },
  {
    name: 'young: prices since 2025-03-05, 1W to 1Y filled, 2Y to 10Y null',
    symbol: 'BBBB',
    bars: [{ date: '2025-03-05', close: 20 }, { date: '2025-08-01', close: 18.5 }, { date: '2025-12-03', close: 21.4 }, { date: '2025-12-04', close: 22.1 }, { date: '2026-06-04', close: 19.75 }, { date: '2026-09-04', close: 23.6 }, { date: '2026-11-04', close: 24.8 }, { date: '2026-11-27', close: 23.3 }, { date: '2026-12-02', close: 24.05 }, { date: '2026-12-04', close: 24.1 }],
    expected: { asOf: '2026-12-04', close: 24.1, since: '2025-03-05', low: [23.3, 23.3, 23.3, 19.75, 19.75, null, null, null, null], high: [24.1, 24.8, 24.8, 24.8, 24.8, null, null, null, null] },
  },
  {
    name: 'flat: one close for a month; the first bar sits exactly on the 1M start, so 1M is covered, 1Q and longer are not',
    symbol: 'CCCC',
    bars: [{ date: '2026-09-30', close: 5 }, { date: '2026-10-15', close: 5 }, { date: '2026-10-24', close: 5 }, { date: '2026-10-31', close: 5 }],
    expected: { asOf: '2026-10-31', close: 5, since: '2026-09-30', low: [5, 5, null, null, null, null, null, null, null], high: [5, 5, null, null, null, null, null, null, null] },
  },
  {
    name: 'one bar: no entry',
    symbol: 'DDDD',
    bars: [{ date: '2026-10-31', close: 7 }],
    expected: null,
  },
];

test('the shared vector: window starts', () => {
  RANGE_START.forEach((c) => expect(`${c.lastDate} ${c.window} ${rangeStart(c.lastDate, c.window)}`).toBe(`${c.lastDate} ${c.window} ${c.start}`));
});

test('the shared vector: entries', () => {
  CASES.forEach((c) => expect({ name: c.name, got: priceRanges(c.bars) }).toEqual({ name: c.name, got: c.expected }));
  // the input in any order, a repeated date (the last one kept) and bars without a positive close give the same entry
  const young = CASES[1]!;
  const messy: DailyBar[] = young.bars.slice().reverse().concat([{ date: '2026-12-04', close: 0 }, { date: '2026-11-04', close: Number.NaN }]);
  messy.unshift({ date: '2026-12-04', close: 99 });
  expect(priceRanges(messy)).toEqual(young.expected);
});

// a made-up feed in the file shape of the pattern
const feed = (windows: string[], ranges: Record<string, unknown>) => ({ schemaVersion: 1, generatedAt: '2026-12-05T01:02:03Z', basis: 'Close', windows, counts: { symbols: Object.keys(ranges).length }, ranges });
const NINE = RANGE_WINDOWS.slice() as string[];
const entry = (close: number, low: Array<number | null>, high: Array<number | null>) => ({ asOf: '2026-12-04', close, since: '2012-05-18', low, high });

test('a feed maps its windows by name: an extra window and another order still read right, a missing one is null', () => {
  const r = parseRangesFeed(feed(['2W', ...NINE.slice().reverse()], { AAAA: entry(10, [7, 1, 2, 3, 4, 5, 6, 7, 8, 9], [70, 10, 20, 30, 40, 50, 60, 70, 80, 90]) }), 'stocks');
  expect(r.AAAA).toEqual({ asOf: '2026-12-04', close: 10, since: '2012-05-18', low: [9, 8, 7, 6, 5, 4, 3, 2, 1], high: [90, 80, 70, 60, 50, 40, 30, 20, 10], source: 'stocks' });
  const short = parseRangesFeed(feed(['1W', '1Y'], { AAAA: entry(10, [9, 5], [11, 15]) }), 'etfs');
  expect(short.AAAA!.low).toEqual([9, null, null, null, 5, null, null, null, null]);
});

test('a feed drops bad entries and never throws on a foreign shape', () => {
  const nine = (x: number | null) => NINE.map(() => x);
  const r = parseRangesFeed(feed(NINE, {
    GOOD: entry(10, nine(9), nine(11)),
    YOUNG: entry(10, nine(null), nine(null)),
    BADDATE: { ...entry(10, nine(9), nine(11)), asOf: '12/04/2026' },
    SHORT: entry(10, [9], [11]),
    TEXT: { ...entry(10, nine(9), nine(11)), low: nine(9).map(String) },
    NOCLOSE: entry(0, nine(9), nine(11)),
    NULLENTRY: null,
  }), 'stocks');
  expect(Object.keys(r).sort()).toEqual(['GOOD', 'YOUNG']);
  [null, undefined, 5, 'x', [], {}, { windows: NINE }, { windows: 'x', ranges: {} }, { windows: NINE, ranges: [] }].forEach((x) => expect(parseRangesFeed(x, 'stocks')).toEqual({}));
});

test('the spellings of a symbol: as given, a class share with a dash, a 4+ letter one split before its last letter', () => {
  expect(rangeTickers('BRK/B')).toEqual(['BRK/B', 'BRK-B']);
  expect(rangeTickers('BRK.B')).toEqual(['BRK.B', 'BRK-B']);
  expect(rangeTickers('BRKB')).toEqual(['BRKB', 'BRK-B']);
  expect(rangeTickers('AAA')).toEqual(['AAA']);
  expect(rangeTickers(' FAKEX* ')).toEqual(['FAKEX', 'FAKE-X']);
  expect(rangeTickers('')).toEqual([]);
});

const r = (close: number, source: SymbolRanges['source']): SymbolRanges => ({ asOf: '2026-12-04', close, since: '2012-05-18', low: NINE.map(() => close * 0.9), high: NINE.map(() => close * 1.1), source });

test('the source of a symbol: Stocks before a brand before Fidelity, a class share found by its dash', () => {
  const stocks = { AAAA: r(10, 'stocks'), 'BRK-B': r(400, 'stocks') };
  const etfs = { AAAA: r(10, 'etfs'), EEEE: r(50, 'etfs') };
  const fidelity = { AAAA: r(10, 'fidelity'), EEEE: r(50, 'fidelity'), FFFFX: r(20, 'fidelity') };
  const all = [stocks, etfs, fidelity];
  expect(pickRanges('AAAA', 10, all)!.source).toBe('stocks');
  expect(pickRanges('EEEE', 50, all)!.source).toBe('etfs');
  expect(pickRanges('FFFFX', 20, all)!.source).toBe('fidelity');
  expect(pickRanges('BRK/B', 410, all)).toBe(stocks['BRK-B']);
  expect(pickRanges('ZZZZ', 10, all)).toBeNull();
  expect(pickRanges('AAAA', 10, [undefined, etfs])!.source).toBe('etfs');
});

test('an entry far from the last price is skipped: a 10x wrong match falls through to the next source', () => {
  const stocks = { AAAA: r(100, 'stocks') };
  const etfs = { AAAA: r(10, 'etfs') };
  expect(pickRanges('AAAA', 10, [stocks, etfs])!.source).toBe('etfs');
  expect(pickRanges('AAAA', 10, [stocks])).toBeNull();
  // 50% away is still in, no last price means no guard
  expect(pickRanges('AAAA', 150, [stocks])!.source).toBe('stocks');
  expect(pickRanges('AAAA', undefined, [stocks])!.source).toBe('stocks');
});

test('the split guard (FIN9): an entry of the last two sessions is within 2% of the last price or the previous close', () => {
  // made-up AAAA closed at 100 on Fri Dec 4 (r); today is Mon Dec 7
  const stocks = { AAAA: r(100, 'stocks') };
  const fidelity = { AAAA: { ...r(50, 'fidelity'), asOf: '2026-12-07' } };
  // a 2:1 split on Monday: last price 50, Fidelity's previous close adjusted to 50; the 50% guard alone let it in
  expect(pickRanges('AAAA', 50, [stocks])!.source).toBe('stocks');
  expect(pickRanges('AAAA', 50, [stocks], '2026-12-07', 50)).toBeNull();
  expect(pickRanges('AAAA', 50, [stocks, undefined, fidelity], '2026-12-07', 50)!.source).toBe('fidelity');
  // a 3:2 split: 66.67 both
  expect(pickRanges('AAAA', 66.67, [stocks], '2026-12-07', 66.67)).toBeNull();
  // a -9% day: last price 91, previous close 100 = the feed's close: kept
  expect(pickRanges('AAAA', 91, [stocks], '2026-12-07', 100)!.source).toBe('stocks');
  // the feed already has Monday's close: it is the last price
  expect(pickRanges('AAAA', 91, [{ AAAA: { ...r(91, 'stocks'), asOf: '2026-12-07' } }], '2026-12-07', 100)!.source).toBe('stocks');
  // a weekend: Friday's close is the last price, the previous close is Thursday's
  expect(pickRanges('AAAA', 100, [stocks], '2026-12-06', 110)!.source).toBe('stocks');
  // an entry one workday behind (Friday on Tuesday) gets the 50% guard only; no previous close, no split guard
  expect(pickRanges('AAAA', 91, [stocks], '2026-12-08', 95)!.source).toBe('stocks');
  expect(pickRanges('AAAA', 50, [stocks], '2026-12-07')!.source).toBe('stocks');
  // within 2% either way is in, more is out
  const guard = splitGuard(100, 90, '2026-12-07')!;
  expect([98.1, 101.9, 88.3, 91.7, 97.9, 93].map((close) => guard({ asOf: '2026-12-04', close }))).toEqual([true, true, true, true, false, false]);
  expect(splitGuard(undefined, 90, '2026-12-07')).toBeUndefined();
  expect(splitGuard(100, 90, undefined)).toBeUndefined();
  // Fidelity's previous close: the last price minus the change of the day
  expect(prevCloseOf({ lastPrice: 91, lastPriceChange: -9 })).toBe(100);
  expect(prevCloseOf({ lastPrice: 91 })).toBeUndefined();
  expect(prevCloseOf({ lastPrice: 5, lastPriceChange: 5 })).toBeUndefined();
});

test('a stale entry is skipped by the New York session date: more than one workday behind', () => {
  const at = (asOf: string, source: SymbolRanges['source']): SymbolRanges => ({ ...r(100, source), asOf });
  // Friday Dec 4 on Monday Dec 7: nothing between, kept
  expect(pickRanges('AAAA', 100, [{ AAAA: at('2026-12-04', 'stocks') }], '2026-12-07')!.source).toBe('stocks');
  // Sunday Dec 6 counts as the Monday session
  expect(pickRanges('AAAA', 100, [{ AAAA: at('2026-12-04', 'stocks') }], '2026-12-06')!.source).toBe('stocks');
  // Nov 20 on Dec 7: skipped, the fresh Fidelity entry is reached; all stale gives null
  const fresh = { AAAA: at('2026-12-04', 'fidelity') };
  expect(pickRanges('AAAA', 100, [{ AAAA: at('2026-11-20', 'stocks') }, undefined, fresh], '2026-12-07')!.source).toBe('fidelity');
  expect(pickRanges('AAAA', 100, [{ AAAA: at('2026-11-20', 'stocks') }], '2026-12-07')).toBeNull();
  // without today there is no rule
  expect(pickRanges('AAAA', 100, [{ AAAA: at('2026-11-20', 'stocks') }])!.source).toBe('stocks');
});

test('a window widens by the last price both ways; an empty window stays empty', () => {
  const e: SymbolRanges = { asOf: '2026-12-04', close: 24.1, since: '2025-03-05', low: [23.3, 23.3, 23.3, 19.75, 19.75, null, null, null, null], high: [24.1, 24.8, 24.8, 24.8, 24.8, null, null, null, null], source: 'etfs' };
  expect(windowRange(e, '1W')).toEqual({ low: 23.3, high: 24.1 });
  expect(windowRange(e, '1W', 24)).toEqual({ low: 23.3, high: 24.1 });
  expect(windowRange(e, '1W', 25)).toEqual({ low: 23.3, high: 25 });
  expect(windowRange(e, '1M', 20)).toEqual({ low: 20, high: 24.8 });
  expect(windowRange(e, '2Y', 25)).toBeNull();
  expect(windowRange(null, '1W', 25)).toBeNull();
});

test('a stored map of Fidelity entries reads through the feed checks, every entry marked fidelity', () => {
  const ok = { asOf: '2026-11-24', close: 20, since: '2015-01-02', low: [19, 18, 17, 16, 15, 14, 13, 12, 11], high: [21, 22, 23, 24, 25, 26, 27, 28, 29], source: 'stocks' };
  expect(cleanRanges({ AAAAX: ok, BADX: { ...ok, low: [1] }, ODDX: { ...ok, asOf: 'yesterday' } })).toEqual({ AAAAX: { ...ok, source: 'fidelity' } });
  expect(cleanRanges({})).toEqual({});
  [undefined, null, 'x', [ok]].forEach((raw) => expect(cleanRanges(raw)).toBeUndefined());
});
