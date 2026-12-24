/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { columnTypes, filterRows } from '../../shared/typed-columns';
import { FIELD_COLUMNS, LEVEL_COLUMNS, NEW_COLUMN_KEYS, NEW_COLUMNS_BY_V, RANGE52_PCT, RANGE_KEYS, fieldText, fieldValue, isCandleKey, isRangeKey, positionColumn, sortPositions } from './position-columns';
import { RANGE_WINDOWS, type SymbolRanges } from '../../shared/price-ranges';
import type { Candle, SymbolCandles } from '../../shared/price-candles';
import { setCandleClock } from './price-candles';

// made-up positions
const pos = (symbol: string, more: Partial<Position> = {}): Position => ({ account: 'A', kind: 'position', symbol, description: `${symbol} DEMO`, fields: {}, ...more });
const syms = (ps: Position[]) => ps.map((p) => p.symbol).join(' ');
const PS = [
  pos('QQ', { paymentFrequency: 'Quarterly', marketCap: 3e9, exDate: '2026-12-12', payDate: '2027-01-05', sector: 'Energy', lastPrice: 52.3, dividendAmount: 0.25, quantity: 0.1, currentValue: 5.23, low52: 40, high52: 60 }),
  pos('MM', { paymentFrequency: 'Monthly', marketCapText: 'Mid cap ($9.50B)', exDate: '2026-11-30', payDate: '2026-12-03', sector: 'Utilities', lastPrice: 10, dividendAmount: 0.05, quantity: 100, currentValue: 1000, low52: 9, high52: 10 }),
  pos('AA', { paymentFrequency: 'Annually', marketCap: 250e9, marketCapText: 'Large cap ($250.00B)', exDate: '2027-03-01', sector: '--', lastPrice: 200, quantity: 2, currentValue: 400, low52: 190, high52: 400 }),
  pos('SS', { paymentFrequency: 'Semi-annually', marketCap: 800e6, payDate: '2026-12-20', lastPrice: 5, quantity: 10, currentValue: 50 }),
  pos('NN'),
];
const KEYS = ['symbol', 'drip', 'dripUsd', 'currentValue', 'quantity', 'paymentFrequency', 'marketCap', 'high52', 'exDate', 'payDate', 'sector'];
const COLS = KEYS.map((k) => positionColumn(k));
const TYPES = columnTypes(COLS, PS).types;

test('every Positions column gets its type from what it shows', () => {
  expect(TYPES).toEqual({ symbol: 'string', drip: 'number', dripUsd: 'currency', currentValue: 'currency', quantity: 'number', paymentFrequency: 'frequency', marketCap: 'currency', high52: 'percent', exDate: 'date', payDate: 'date', sector: 'string' });
});

test('payment frequency: desc from monthly to annually, asc from annually to monthly (it was alphabetical)', () => {
  expect(syms(sortPositions(PS, 'paymentFrequency', -1))).toBe('MM QQ SS AA NN');
  expect(syms(sortPositions(PS, 'paymentFrequency', 1))).toBe('AA SS QQ MM NN');
});

test('market cap sorts by the number, also the one inside Fidelity\'s words when no number came', () => {
  expect(syms(sortPositions(PS, 'marketCap', -1))).toBe('AA MM QQ SS NN');
  expect(syms(sortPositions(PS, 'marketCap', 1))).toBe('SS QQ MM AA NN');
  expect(syms(filterRows(PS, COLS, TYPES, { marketCap: '>5B' }))).toBe('MM AA');
});

test('ex and pay dates sort by the calendar, no date last', () => {
  expect(syms(sortPositions(PS, 'exDate', 1))).toBe('MM QQ AA SS NN');
  expect(syms(sortPositions(PS, 'exDate', -1))).toBe('AA QQ MM SS NN');
  expect(syms(sortPositions(PS, 'payDate', 1))).toBe('MM SS QQ AA NN');
  expect(syms(filterRows(PS, COLS, TYPES, { exDate: '<Dec-01-2026' }))).toBe('MM');
  expect(syms(filterRows(PS, COLS, TYPES, { payDate: '2026-12' }))).toBe('MM SS');
});

test('DRIP and DRIP $ sort by the gap, the 52-week range by where the price sits in it; nothing to show goes last', () => {
  // QQ needs 0.14 share more, MM already reinvests; the rest pay no known dividend
  expect(syms(sortPositions(PS, 'drip', -1))).toBe('QQ MM AA SS NN');
  expect(syms(sortPositions(PS, 'dripUsd', 1))).toBe('MM QQ AA SS NN');
  expect(syms(sortPositions(PS, 'high52', -1))).toBe('MM QQ AA SS NN');
  expect(syms(sortPositions(PS, 'high52', 1))).toBe('AA QQ MM SS NN');
  expect(syms(filterRows(PS, COLS, TYPES, { high52: '>=60' }))).toBe('QQ MM');
  expect(syms(filterRows(PS, COLS, TYPES, { drip: '>0' }))).toBe('QQ');
});

test('text columns: A to Z in any case, "--" and nothing last in both directions', () => {
  expect(syms(sortPositions(PS, 'sector', 1))).toBe('QQ MM AA SS NN');
  expect(syms(sortPositions(PS, 'sector', -1))).toBe('MM QQ AA SS NN');
  expect(syms(sortPositions(PS, 'symbol', 1))).toBe('AA MM NN QQ SS');
});

test('the Symbol filter is the search by symbol or name', () => {
  expect(syms(filterRows(PS, COLS, TYPES, { symbol: 'mm' }))).toBe('MM');
  expect(syms(filterRows(PS, COLS, TYPES, { symbol: 'demo' }))).toBe('QQ MM AA SS NN');
  expect(syms(filterRows(PS, COLS, TYPES, { symbol: 'qq, ss' }))).toBe('QQ SS');
  expect(syms(filterRows(PS, COLS, TYPES, { symbol: 'zzz' }))).toBe('');
});

test('a column with no entry reads its own field or the grid field, typed like the rest', () => {
  const ps = [pos('B', { costBasisPerShare: 5, fields: { foo_rate: '2.5%' } }), pos('A', { costBasisPerShare: 20, fields: { foo_rate: '10%' } }), pos('C')];
  expect(syms(sortPositions(ps, 'costBasisPerShare', -1))).toBe('A B C');
  expect(columnTypes([positionColumn('foo_rate')], ps).types.foo_rate).toBe('percent');
  expect(syms(sortPositions(ps, 'foo_rate', 1))).toBe('B A C');
});

test('the rest of the Fidelity columns: one field each, shown in its format, sorted by its number', () => {
  const p = (fields: Record<string, string | number | boolean>): Position => ({ account: 'A', kind: 'position', symbol: 'X', description: '', fields });
  const col = (key: string) => FIELD_COLUMNS.find((c) => c.key === key)!;
  expect(new Set(FIELD_COLUMNS.map((c) => c.key)).size).toBe(FIELD_COLUMNS.length);
  expect(fieldText(p({ bid_price: 12.5 }), col('bid'))).toBe('$12.50');
  expect(fieldText(p({ one_year: 12.345 }), col('return1y'))).toBe('+12.35%');
  expect(fieldText(p({ expense_ratio_net: 0.09 }), col('expenseNet'))).toBe('0.09%');
  expect(fieldText(p({ volume: 1234567 }), col('volume'))).toBe('1,234,567');
  expect(fieldText(p({ shares_outstanding: 2.5e9 }), col('sharesOut'))).toBe('2.50B');
  expect(fieldText(p({ year_high_date: '2026-03-05' }), col('high52Date'))).toBe('Mar-05-2026');
  expect(fieldText(p({ is_hard_to_borrow: true }), col('hardToBorrow'))).toBe('✓');
  expect(fieldText(p({ is_hard_to_borrow: false }), col('hardToBorrow'))).toBe('');
  expect(fieldText(p({ morningstar_rate: 4 }), col('morningstar'))).toBe('★★★★');
  expect(fieldText(p({}), col('bid'))).toBe('');
  // the analyst rating reads as words and sorts by its score
  expect(fieldValue(p({ equity_summary_rating: 'Bullish', equity_summary_score: 7.5 }), col('analystRating'))).toBe(7.5);
  const rows = [p({ volume: 10 }), p({}), p({ volume: 300 })];
  expect<unknown[]>(sortPositions(rows, 'volume', -1).map((r) => r.fields.volume)).toEqual([300, 10, undefined]);
  expect(NEW_COLUMN_KEYS).toContain('todayGlBoth');
  expect(NEW_COLUMN_KEYS).toContain('cusip');
});

test('the price ranges 1W to 10Y, 52W range % the 1Y one', () => {
  const nine = RANGE_WINDOWS.map((w) => RANGE_KEYS[w]);
  expect(nine).toEqual(['range1w', 'range1m', 'range1q', 'range6m', RANGE52_PCT, 'range2y', 'range3y', 'range5y', 'range10y']);
  expect(isRangeKey('range1y')).toBe(false); // gone since columns version 14
  nine.forEach((k) => expect(isRangeKey(k)).toBe(true));
  expect(isRangeKey('high52')).toBe(false); // Fidelity's own 52-week range is not one of ours
});

test('a range column sorts and filters by where the last price sits, 0..100%, the ranges widened by it; empty cells last', () => {
  const r = (low: Array<number | null>, high: Array<number | null>): SymbolRanges => ({ asOf: '2026-12-04', close: 50, since: '2025-03-05', low, high, source: 'stocks' });
  const full = (lo: number, hi: number) => r(RANGE_WINDOWS.map(() => lo), RANGE_WINDOWS.map(() => hi));
  const young = r([40, 40, 40, 40, 40, null, null, null, null], [60, 60, 60, 60, 60, null, null, null, null]);
  const ps = [pos('LOW', { lastPrice: 42, ranges: full(40, 60) }), pos('NONE', { lastPrice: 10 }), pos('HIGH', { lastPrice: 58, ranges: full(40, 60) }), pos('NEW', { lastPrice: 70, ranges: young })];
  const col = positionColumn('range1m');
  expect(col.value!(ps[0]!)).toBeCloseTo(10);
  expect(col.text(ps[0]!)).toBe('10.00%');
  expect(col.value!(ps[3]!)).toBe(100); // a new high today: the window widened to it
  expect(col.value!(ps[1]!)).toBeUndefined();
  expect(columnTypes([col], ps).types.range1m).toBe('percent');
  expect(syms(sortPositions(ps, 'range1m', -1))).toBe('NEW HIGH LOW NONE');
  expect(syms(sortPositions(ps, 'range1m', 1))).toBe('LOW HIGH NEW NONE');
  // a window the security is too young for is empty
  expect(positionColumn('range2y').value!(ps[3]!)).toBeUndefined();
  expect(syms(filterRows(ps, [col], { range1m: 'percent' }, { range1m: '>50' }))).toBe('HIGH NEW');
  // the header examples: <=50 = in the lower half; 1W =0 = at or under every close of the week
  expect(syms(filterRows(ps, [col], { range1m: 'percent' }, { range1m: '<=50' }))).toBe('LOW');
  const week = positionColumn('range1w');
  const lows = ps.concat(pos('UNDER', { lastPrice: 38, ranges: full(40, 60) }), pos('AT', { lastPrice: 40, ranges: full(40, 60) }));
  expect(syms(filterRows(lows, [week], { range1w: 'percent' }, { range1w: '=0' }))).toBe('UNDER AT');
});

test('52W range %: where the last price sits in our own 1Y range, sorted and filtered as a percent, "--" and empty cells last', () => {
  const r = (lo: number | null, hi: number | null): SymbolRanges => ({ asOf: '2026-12-04', close: 50, since: '2016-03-05', low: RANGE_WINDOWS.map(() => lo), high: RANGE_WINDOWS.map(() => hi), source: 'etfs' });
  // Fidelity's own 52-week ends differ on purpose: the column reads only the 1Y range
  const ps = [pos('MID', { lastPrice: 50, ranges: r(40, 60), low52: 49, high52: 51 }), pos('NONE', { lastPrice: 10, low52: 5, high52: 20 }), pos('TOP', { lastPrice: 59, ranges: r(40, 60) }), pos('LOW', { lastPrice: 41, ranges: r(40, 60) })];
  const col = positionColumn(RANGE52_PCT);
  expect(RANGE52_PCT).toBe('range52Pct');
  expect(col.text(ps[0]!)).toBe('50.00%');
  expect(col.text(ps[1]!)).toBe('--');
  expect(col.value!(ps[1]!)).toBeUndefined();
  expect(columnTypes([col], ps).types.range52Pct).toBe('percent');
  expect(syms(sortPositions(ps, RANGE52_PCT, -1))).toBe('TOP MID LOW NONE');
  expect(syms(sortPositions(ps, RANGE52_PCT, 1))).toBe('LOW MID TOP NONE');
  expect(syms(filterRows(ps, [col], { range52Pct: 'percent' }, { range52Pct: '>50' }))).toBe('TOP');
  expect(syms(filterRows(ps, [col], { range52Pct: 'percent' }, { range52Pct: '>=50' }))).toBe('MID TOP');
  // the discount filter: in the lower half of the year
  expect(syms(filterRows(ps, [col], { range52Pct: 'percent' }, { range52Pct: '<=50' }))).toBe('MID LOW');
  // one of our range columns: it reads the price ranges data
  expect(isRangeKey(RANGE52_PCT)).toBe(true);
  expect(isRangeKey('high52')).toBe(false);
});

// made-up candles, the feed's last day Friday 2026-12-04 (the reader's today is set below): B = the week before, P = the last closed week
const candles = (P: Candle, more: Partial<SymbolCandles> = {}): SymbolCandles => ({ asOf: '2026-12-04', close: 50, since: '2012-05-18', D: [null, ['2026-12-03', 49, 49, 49], ['2026-12-04', 50, 50, 50]], W: [['2026-11-16', 40, 50, 45], P, ['2026-11-30', 48, 50, 50]], M: [null, null, ['2026-12-01', 48, 50, 50]], Q: [null, null, null], Y: [null, null, null], ath: [null, [60, '2026-01-05']], source: 'stocks', ...more });

test('the candle columns after our ranges, hidden once by columns version 15', () => {
  const keys = LEVEL_COLUMNS.map((c) => c.key).concat('athPct', 'sweep');
  expect(keys).toEqual(['pdlPct', 'pdhPct', 'pwlPct', 'pwhPct', 'pmlPct', 'pmhPct', 'pqlPct', 'pqhPct', 'pylPct', 'pyhPct', 'athPct', 'sweep']);
  expect(NEW_COLUMNS_BY_V[15]).toEqual(keys);
  keys.forEach((k) => { expect(isCandleKey(k)).toBe(true); expect(isRangeKey(k)).toBe(false); });
  expect(isCandleKey('range1w')).toBe(false);
});

test('a level column sorts and filters by the last price against the previous candle; ATH % never above 0; empty cells last', () => {
  setCandleClock(() => Date.UTC(2026, 11, 4, 18));
  const ps = [
    pos('DIP', { lastPrice: 38, candles: candles(['2026-11-23', 39, 46, 44]) }), // swept the low 40, closed back above: PWL
    pos('TOP', { lastPrice: 49, candles: candles(['2026-11-23', 42, 52, 48]) }), // swept the high 50, closed back under: PWH
    pos('BOTH', { lastPrice: 41, candles: candles(['2026-11-23', 38, 51, 45]) }), // an outside week: both
    pos('NONE', { lastPrice: 10 }),
  ];
  const pwl = positionColumn('pwlPct');
  expect(pwl.value!(ps[0]!)).toBeCloseTo((38 / 39 - 1) * 100);
  expect(pwl.text(ps[0]!)).toBe('-2.56%');
  expect(pwl.text(ps[3]!)).toBe('--');
  expect(columnTypes([pwl], ps).types.pwlPct).toBe('percent');
  expect(syms(sortPositions(ps, 'pwlPct', 1))).toBe('DIP BOTH TOP NONE');
  expect(syms(filterRows(ps, [pwl], { pwlPct: 'percent' }, { pwlPct: '<0' }))).toBe('DIP');
  const ath = positionColumn('athPct');
  expect(ath.value!(ps[1]!)).toBeCloseTo((49 / 60 - 1) * 100);
  expect(ath.value!(pos('NEW', { lastPrice: 70, candles: candles(['2026-11-23', 42, 52, 48]) }))).toBe(0);
  // Sweep: the chips as text, A to Z = the strongest first (two chips over one), empty cells last both ways
  const sweep = positionColumn('sweep');
  expect(ps.map((p) => sweep.text(p))).toEqual(['PWL', 'PWH', 'PWH PWL', '']);
  expect(columnTypes([sweep], ps).types.sweep).toBe('string');
  expect(syms(sortPositions(ps, 'sweep', 1))).toBe('BOTH DIP TOP NONE');
  expect(syms(sortPositions(ps, 'sweep', -1))).toBe('DIP TOP BOTH NONE');
  expect(syms(filterRows(ps, [sweep], { sweep: 'string' }, { sweep: 'PWL' }))).toBe('DIP BOTH');
  expect(syms(filterRows(ps, [sweep], { sweep: 'string' }, { sweep: 'PWH, PMH' }))).toBe('TOP BOTH');
  setCandleClock(null);
});

test('word columns of Positions stay text with a saved numeric type; numeric columns keep theirs', () => {
  const rows = [pos('Demo', { paymentFrequency: 'Monthly', sector: 'Energy', fields: { meta_security_type: 'ETF', headline_time_text: '1h ago' } }), pos('1111', { paymentFrequency: 'Quarterly', sector: 'Utilities', fields: { meta_security_type: 'Equity' } })];
  const keys = ['paymentFrequency', 'securityType', 'sector', 'industry', 'cusip', 'marketCap'];
  const { types } = columnTypes(keys.map((k) => positionColumn(k)), rows, { paymentFrequency: 'currency', securityType: 'percent', sector: 'number', industry: 'date', cusip: 'currency', marketCap: 'percent' });
  expect(types).toEqual({ paymentFrequency: 'frequency', securityType: 'string', sector: 'string', industry: 'string', cusip: 'string', marketCap: 'percent' });
  // the word columns of the table: text format fields (but the news) and these two
  const words = FIELD_COLUMNS.filter((c) => c.format === 'text' && c.key !== 'news').map((c) => c.key).concat('sector', 'paymentFrequency');
  words.forEach((k) => expect(positionColumn(k).allowed).toBeDefined());
  expect(positionColumn('paymentFrequency').allowed).toEqual(['string', 'frequency']);
  expect(positionColumn('news').allowed).toBeUndefined();
  expect(positionColumn('marketCap').allowed).toBeUndefined();
});

test('the dividend column shows, sorts and filters the dividend a position keeps when its row has no such field', () => {
  const c = FIELD_COLUMNS.find((x) => x.key === 'dividendAmount')!;
  const kept = pos('KEPT', { dividendAmount: 1 });
  expect([fieldText(kept, c), fieldValue(kept, c)]).toEqual(['$1.00', 1]);
  expect(fieldText(pos('ROWF', { fields: { dividend_amount: 0.5 }, dividendAmount: 1 }), c)).toBe('$0.50');
  expect(fieldText(pos('NONE'), c)).toBe('');
  const col = positionColumn('dividendAmount')!;
  expect(syms(filterRows([kept, pos('NONE')], [col], { dividendAmount: 'currency' }, { dividendAmount: '>0' }))).toBe('KEPT');
});
