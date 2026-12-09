/// <reference types="bun" />
/// <reference lib="esnext" />
// The reader of the candles feed. The cases below are the shared test vector of the workspace pattern candles-feed
// (.claude/docs/patterns/candles-feed/vector.json: its periodStart, previousStart and reader cases, the expected entries of
// AAAA BBBB CCCC EEEE), carried inline because CI cannot read the workspace; made-up symbols and closes
import { expect, test } from 'bun:test';
import { SWEEP_CHIPS, athPct, athView, candleSignals, candlesOf, candleView, cleanEntry, feedEntry, levelPct, nyDate, parseCandlesFeed, periodEnd, periodStart, pickCandles, previousStart, sessionDate, sweepRank, sweepText, sweeps, type SymbolCandles, type Timeframe } from './price-candles';

const ENTRIES: Record<string, unknown> = {
  AAAA: {"asOf":"2026-01-02","close":99,"since":"2023-06-15","D":[["2025-12-30",98,98,98],["2025-12-31",97.25,97.25,97.25],["2026-01-02",99,99,99]],"W":[["2025-12-15",91,91,91],["2025-12-22",92,95,95],["2025-12-29",96.5,99,99]],"M":[["2025-11-01",97,100,97],["2025-12-01",91,101,97.25],["2026-01-01",99,99,99]],"Q":[["2025-07-01",88,90,88],["2025-10-01",85,101,97.25],["2026-01-01",99,99,99]],"Y":[["2024-01-01",60,80.1234,60],["2025-01-01",70,101,97.25],["2026-01-01",99,99,99]],"ath":[[100,"2025-11-03"],[101,"2025-12-12"]]},
  BBBB: {"asOf":"2026-03-18","close":10.3,"since":"2026-02-17","D":[["2026-03-03",10.4,10.4,10.4],["2026-03-16",10.1,10.1,10.1],["2026-03-18",10.3,10.3,10.3]],"W":[["2026-03-02",10.2,10.4,10.4],null,["2026-03-16",10.1,10.3,10.3]],"M":[null,["2026-02-01",9.8,10.5,9.8],["2026-03-01",10.1,10.4,10.3]],"Q":[null,null,["2026-01-01",9.8,10.5,10.3]],"Y":[null,null,["2026-01-01",9.8,10.5,10.3]],"ath":[null,[10.5,"2026-02-18"]]},
  CCCC: {"asOf":"2026-06-30","close":39,"since":"2025-01-06","D":[["2026-06-26",33.5,33.5,33.5],["2026-06-29",42.5,42.5,42.5],["2026-06-30",39,39,39]],"W":[["2026-06-15",33,34,33],["2026-06-22",32,36,33.5],["2026-06-29",39,42.5,39]],"M":[["2026-04-01",30,30,30],["2026-05-01",31,35,33],["2026-06-01",32,42.5,39]],"Q":[null,["2026-01-01",40,40,40],["2026-04-01",30,42.5,39]],"Y":[null,["2025-01-01",20,40,40],["2026-01-01",30,42.5,39]],"ath":[[40,"2025-08-14"],[40,"2025-08-14"]]},
  EEEE: {"asOf":"2026-12-04","close":5.5,"since":"2026-12-03","D":[null,["2026-12-03",5,5,5],["2026-12-04",5.5,5.5,5.5]],"W":[null,null,["2026-11-30",5,5.5,5.5]],"M":[null,null,["2026-12-01",5,5.5,5.5]],"Q":[null,null,["2026-10-01",5,5.5,5.5]],"Y":[null,null,["2026-01-01",5,5.5,5.5]],"ath":[null,null]},
};
const PERIOD_START: Array<[Timeframe, string, string]> = [["W", "2026-03-01", "2026-02-23"], ["W", "2026-03-02", "2026-03-02"], ["W", "2027-01-01", "2026-12-28"], ["M", "2028-02-29", "2028-02-01"], ["Q", "2026-05-31", "2026-04-01"], ["Q", "2026-12-31", "2026-10-01"], ["Y", "2026-12-31", "2026-01-01"], ["D", "2026-12-04", "2026-12-04"]];
const PREVIOUS_START: Array<[Timeframe, string, string]> = [["W", "2026-01-05", "2025-12-29"], ["M", "2026-01-01", "2025-12-01"], ["M", "2026-03-01", "2026-02-01"], ["Q", "2026-01-01", "2025-10-01"], ["Y", "2026-01-01", "2025-01-01"]];
interface ReaderCase { name: string; symbol: string; today: string; session: string; timeframes: Record<string, { rolled: boolean; stale: string | null; before: string | null; previous: string | null; current: string | null; partial: boolean; signals: string[] }>; ath: { stale: string | null; old: [number, string] | null; level: number | null; signal: string | null } }
const READER: ReaderCase[] = [
  {"name":"the feed's last day: nothing rolled","symbol":"CCCC","today":"2026-06-30","session":"2026-06-30","timeframes":{"D":{"rolled":false,"stale":null,"before":"2026-06-26","previous":"2026-06-29","current":"2026-06-30","partial":false,"signals":["aboveHigh"]},"W":{"rolled":false,"stale":null,"before":"2026-06-15","previous":"2026-06-22","current":"2026-06-29","partial":false,"signals":["sweptHigh","sweptLow"]},"M":{"rolled":false,"stale":null,"before":"2026-04-01","previous":"2026-05-01","current":"2026-06-01","partial":false,"signals":["aboveHigh"]},"Q":{"rolled":false,"stale":null,"before":null,"previous":"2026-01-01","current":"2026-04-01","partial":false,"signals":[]},"Y":{"rolled":false,"stale":null,"before":null,"previous":"2025-01-01","current":"2026-01-01","partial":true,"signals":[]}},"ath":{"stale":null,"old":[40,"2025-08-14"],"level":42.5,"signal":null}},
  {"name":"the next workday: the day, the month and the quarter rolled, the week and the year did not","symbol":"CCCC","today":"2026-07-01","session":"2026-07-01","timeframes":{"D":{"rolled":true,"stale":null,"before":"2026-06-29","previous":"2026-06-30","current":null,"partial":false,"signals":["belowLow"]},"W":{"rolled":false,"stale":null,"before":"2026-06-15","previous":"2026-06-22","current":"2026-06-29","partial":false,"signals":["sweptHigh","sweptLow"]},"M":{"rolled":true,"stale":null,"before":"2026-05-01","previous":"2026-06-01","current":null,"partial":false,"signals":["aboveHigh"]},"Q":{"rolled":true,"stale":null,"before":"2026-01-01","previous":"2026-04-01","current":null,"partial":false,"signals":["sweptHigh","belowLow"]},"Y":{"rolled":false,"stale":null,"before":null,"previous":"2025-01-01","current":"2026-01-01","partial":true,"signals":[]}},"ath":{"stale":null,"old":[40,"2025-08-14"],"level":42.5,"signal":"sweptAth"}},
  {"name":"a Saturday three workdays later: the session is Monday 2026-07-06, every rolled timeframe is stale, the year is not rolled and stays","symbol":"CCCC","today":"2026-07-04","session":"2026-07-06","timeframes":{"D":{"rolled":true,"stale":"feed ends 2026-06-30","before":null,"previous":null,"current":null,"partial":false,"signals":[]},"W":{"rolled":true,"stale":"feed ends 2026-06-30","before":null,"previous":null,"current":null,"partial":false,"signals":[]},"M":{"rolled":true,"stale":"feed ends 2026-06-30","before":null,"previous":null,"current":null,"partial":false,"signals":[]},"Q":{"rolled":true,"stale":"feed ends 2026-06-30","before":null,"previous":null,"current":null,"partial":false,"signals":[]},"Y":{"rolled":false,"stale":null,"before":null,"previous":"2025-01-01","current":"2026-01-01","partial":true,"signals":[]}},"ath":{"stale":"feed ends 2026-06-30","old":null,"level":null,"signal":null}},
  {"name":"a Saturday three days after the last bar: the session is Monday 2026-03-23, Thursday and Friday without a bar make the rolled day and week stale, the month, quarter and year are not rolled and stay","symbol":"BBBB","today":"2026-03-21","session":"2026-03-23","timeframes":{"D":{"rolled":true,"stale":"feed ends 2026-03-18","before":null,"previous":null,"current":null,"partial":false,"signals":[]},"W":{"rolled":true,"stale":"feed ends 2026-03-18","before":null,"previous":null,"current":null,"partial":false,"signals":[]},"M":{"rolled":false,"stale":null,"before":null,"previous":"2026-02-01","current":"2026-03-01","partial":true,"signals":[]},"Q":{"rolled":false,"stale":null,"before":null,"previous":null,"current":"2026-01-01","partial":false,"signals":[]},"Y":{"rolled":false,"stale":null,"before":null,"previous":null,"current":"2026-01-01","partial":false,"signals":[]}},"ath":{"stale":null,"old":null,"level":10.5,"signal":null}},
  {"name":"the last day: the previous week has no bars, the previous month is a partial listing candle","symbol":"BBBB","today":"2026-03-18","session":"2026-03-18","timeframes":{"D":{"rolled":false,"stale":null,"before":"2026-03-03","previous":"2026-03-16","current":"2026-03-18","partial":false,"signals":["belowLow"]},"W":{"rolled":false,"stale":null,"before":"2026-03-02","previous":null,"current":"2026-03-16","partial":false,"signals":[]},"M":{"rolled":false,"stale":null,"before":null,"previous":"2026-02-01","current":"2026-03-01","partial":true,"signals":[]},"Q":{"rolled":false,"stale":null,"before":null,"previous":null,"current":"2026-01-01","partial":false,"signals":[]},"Y":{"rolled":false,"stale":null,"before":null,"previous":null,"current":"2026-01-01","partial":false,"signals":[]}},"ath":{"stale":null,"old":null,"level":10.5,"signal":null}},
  {"name":"a Saturday after the last bar: the session is Monday 2026-01-05, the day and the week rolled","symbol":"AAAA","today":"2026-01-03","session":"2026-01-05","timeframes":{"D":{"rolled":true,"stale":null,"before":"2025-12-31","previous":"2026-01-02","current":null,"partial":false,"signals":["aboveHigh"]},"W":{"rolled":true,"stale":null,"before":"2025-12-22","previous":"2025-12-29","current":null,"partial":false,"signals":["aboveHigh"]},"M":{"rolled":false,"stale":null,"before":"2025-11-01","previous":"2025-12-01","current":"2026-01-01","partial":false,"signals":["sweptHigh","sweptLow"]},"Q":{"rolled":false,"stale":null,"before":"2025-07-01","previous":"2025-10-01","current":"2026-01-01","partial":false,"signals":["aboveHigh","sweptLow"]},"Y":{"rolled":false,"stale":null,"before":"2024-01-01","previous":"2025-01-01","current":"2026-01-01","partial":false,"signals":["aboveHigh"]}},"ath":{"stale":null,"old":[100,"2025-11-03"],"level":101,"signal":"sweptAth"}},
];

const feed = parseCandlesFeed({ schemaVersion: 1, basis: 'Close', timeframes: ['D', 'W', 'M', 'Q', 'Y'], candles: ENTRIES }, 'stocks');
const entry = (symbol: string): SymbolCandles => feed[symbol]!;
const start = (c: [string, number, number, number] | null): string | null => (c ? c[0] : null);

test('vector: period starts and the period before', () => {
  PERIOD_START.forEach(([tf, date, want]) => expect(periodStart(tf, date)).toBe(want));
  PREVIOUS_START.forEach(([tf, s, want]) => expect(previousStart(tf, s)).toBe(want));
  expect(periodEnd('W', '2026-11-30')).toBe('2026-12-06');
  expect(periodEnd('Q', '2026-10-01')).toBe('2026-12-31');
  expect(periodEnd('D', '2026-12-04')).toBe('2026-12-04');
});

test('vector: every reader case gives exactly the expected views, signals and ATH view', () => {
  expect(Object.keys(feed).sort()).toEqual(['AAAA', 'BBBB', 'CCCC', 'EEEE']);
  READER.forEach((r) => {
    expect(sessionDate(r.today)).toBe(r.session);
    (['D', 'W', 'M', 'Q', 'Y'] as Timeframe[]).forEach((tf) => {
      const v = candleView(entry(r.symbol), tf, r.today);
      const want = r.timeframes[tf]!;
      expect<unknown>({ case: r.name, tf, rolled: v.rolled, stale: v.stale, before: start(v.before), previous: start(v.previous), current: start(v.current), partial: v.partial, signals: candleSignals(v) })
        .toEqual({ case: r.name, tf, ...want });
    });
    expect<unknown>({ case: r.name, ...athView(entry(r.symbol), r.today) }).toEqual({ case: r.name, ...r.ath });
  });
});

test('the feed: a foreign shape gives nothing, a bad entry is dropped, the rest stay; the cache shape reads back the same', () => {
  expect(parseCandlesFeed(null, 'stocks')).toEqual({});
  expect(parseCandlesFeed({ ranges: {} }, 'stocks')).toEqual({});
  expect(parseCandlesFeed({ candles: [] }, 'stocks')).toEqual({});
  const good = ENTRIES.EEEE as Record<string, unknown>;
  const bad = {
    DATE: { ...good, asOf: '12/04/2026' },
    TWO: { ...good, W: [null, null] },
    CANDLE: { ...good, M: [null, ['2026-11-01', 5, 5], null] },
    PRICE: { ...good, close: 0 },
    ATH: { ...good, ath: [null] },
    OK: good,
  };
  expect(Object.keys(parseCandlesFeed({ candles: bad }, 'etfs'))).toEqual(['OK']);
  expect(parseCandlesFeed({ candles: bad }, 'etfs').OK!.source).toBe('etfs');
  expect(cleanEntry(feedEntry(entry('AAAA')), 'stocks')).toEqual(entry('AAAA'));
});

test('the 50% guard and the spellings of the ranges pick the candles too', () => {
  const src = { 'BRK-B': entry('CCCC') };
  expect(pickCandles('BRK/B', 40, [undefined, src])).toBe(entry('CCCC'));
  expect(pickCandles('BRK/B', 400, [src])).toBeNull();
  expect(pickCandles('BRK/B', undefined, [src])).toBe(entry('CCCC'));
  // the split guard of the ranges (review FIN9): CCCC closed at 39 on Tue Jun 30; on Wed a 2:1 split (last price and
  // Fidelity's adjusted previous close 19.50) skips it, a -9% day (35.49 after a previous close of 39) keeps it
  expect(pickCandles('BRK/B', 19.5, [src], '2026-07-01', 19.5)).toBeNull();
  expect(pickCandles('BRK/B', 35.49, [src], '2026-07-01', 39)).toBe(entry('CCCC'));
});

test('the New York date and the session: a weekend reads the next Monday, a late evening in UTC is still the day before', () => {
  expect(nyDate(Date.UTC(2026, 11, 8, 3, 0))).toBe('2026-12-07'); // 22:00 in New York
  expect(nyDate(Date.UTC(2026, 11, 8, 6, 0))).toBe('2026-12-08');
  expect(sessionDate('2026-12-05')).toBe('2026-12-07');
  expect(sessionDate('2026-12-06')).toBe('2026-12-07');
  expect(sessionDate('2026-12-07')).toBe('2026-12-07');
});

test('a Monday with a Friday feed: the week rolled and usable; the feed two workdays late: stale, never an old level', () => {
  const a = entry('AAAA'); // asOf Friday 2026-01-02
  const mon = candleView(a, 'W', '2026-01-05');
  expect([mon.rolled, mon.stale, start(mon.previous)]).toEqual([true, null, '2025-12-29']);
  const wed = levelPct(a, 'W', 'L', 99, '2026-01-07'); // Monday and Tuesday without a bar
  expect(wed).toEqual({ value: null, level: null, candle: null, partial: false, why: 'stale', asOf: '2026-01-02' });
  expect(sweeps(a, '2026-01-07').some((s) => s.tf === 'W')).toBe(false);
});

test('the level columns: the live price against the previous candle; a missing candle says why', () => {
  const c = entry('CCCC'); // 2026-06-30: the previous week [06-22, 32, 36, 33.5]
  const low = levelPct(c, 'W', 'L', 30.4, '2026-06-30');
  expect(low.level).toBe(32);
  expect(low.value).toBeCloseTo(-5, 10);
  const high = levelPct(c, 'W', 'H', 37.8, '2026-06-30');
  expect(high.value).toBeCloseTo(5, 10);
  // PDL % and PDH % are the same number: a day has one close
  expect(levelPct(c, 'D', 'L', 40, '2026-06-30').value).toBe(levelPct(c, 'D', 'H', 40, '2026-06-30').value);
  // a previous week without bars and a quarter before the listing
  expect(levelPct(entry('BBBB'), 'W', 'L', 10, '2026-03-18').why).toBe('empty');
  expect(levelPct(entry('BBBB'), 'Q', 'L', 10, '2026-03-18').why).toBe('young');
  expect(levelPct(undefined, 'W', 'L', 10, '2026-03-18').why).toBe('none');
  expect(levelPct(c, 'W', 'L', undefined, '2026-06-30')).toMatchObject({ value: null, level: 32, why: 'price' });
  // a partial listing candle is used and marked
  expect(levelPct(entry('BBBB'), 'M', 'L', 10, '2026-03-18')).toMatchObject({ level: 9.8, partial: true, why: null });
});

test('ATH %: against the highest close the feed knows, this month counted, never above 0', () => {
  const c = entry('CCCC'); // level 42.5 (the current month's high, over the old 40)
  expect(athPct(c, 38.25, '2026-06-30').value).toBeCloseTo(-10, 10);
  expect(athPct(c, 50, '2026-06-30').value).toBe(0);
  expect(athPct(c, 42.5, '2026-06-30').value).toBe(0);
  expect(athPct(entry('EEEE'), 5, '2026-12-04').value).toBeCloseTo((5 / 5.5 - 1) * 100, 10);
  expect(athPct(c, 40, '2026-07-04').why).toBe('stale');
});

test('the Sweep chips: an outside candle gives two, ATH comes first, the strongest first; D never fires', () => {
  const week = sweeps(entry('CCCC'), '2026-06-30');
  expect(sweepText(week)).toBe('PWH PWL');
  expect(week[0]).toEqual({ chip: 'PWH', tf: 'W', side: 'high', level: 34, extreme: 36, close: 33.5, start: '2026-06-22', end: '2026-06-28', partial: false });
  expect(week[1]).toMatchObject({ chip: 'PWL', side: 'low', level: 33, extreme: 32 });
  // the next workday: the month closed under the old ATH after going over it, the quarter swept its high and closed under its low
  const next = sweeps(entry('CCCC'), '2026-07-01');
  expect(sweepText(next)).toBe('ATH PQH PWH PWL');
  expect(next[0]).toEqual({ chip: 'ATH', tf: 'ATH', side: 'high', level: 40, extreme: 42.5, close: 39, start: '2026-06-01', end: '2026-06-30', partial: false });
  expect(sweepText(sweeps(entry('AAAA'), '2026-01-03'))).toBe('ATH PQL PMH PML');
  expect(SWEEP_CHIPS.some((c) => c.startsWith('PD'))).toBe(false);
  ['2026-06-30', '2026-07-01'].forEach((d) => expect(sweeps(entry('CCCC'), d).some((s) => (s.tf as string) === 'D')).toBe(false));
  // stronger: a higher timeframe beats any number of lower ones, then the count
  expect(sweepRank(next)).toBeGreaterThan(sweepRank(week));
  expect(sweepRank(week)).toBeGreaterThan(sweepRank(week.slice(0, 1)));
  expect(sweepRank(sweeps(entry('AAAA'), '2026-01-03').slice(1, 2))).toBeGreaterThan(sweepRank(week));
  expect(sweepRank([])).toBe(0);
});

test('equality at the level is no sweep; a missing candle before it gives none; a partial candle is marked', () => {
  const base = entry('EEEE');
  const make = (W: SymbolCandles['W']): SymbolCandles => ({ ...base, W });
  // went over the high (12 > 11) but closed exactly at it: aboveHigh, no chip; its lowest close equal to the low: no sweep
  const eq = make([['2026-11-16', 10, 11, 10.5], ['2026-11-23', 10, 12, 11], ['2026-11-30', 5, 5.5, 5.5]]);
  expect(candleSignals(candleView(eq, 'W', '2026-12-04'))).toEqual(['aboveHigh']);
  expect(sweeps(eq, '2026-12-04')).toEqual([]);
  const atLow = make([['2026-11-16', 10, 11, 10.5], ['2026-11-23', 9, 10.5, 10], ['2026-11-30', 5, 5.5, 5.5]]);
  expect(candleSignals(candleView(atLow, 'W', '2026-12-04'))).toEqual(['belowLow']);
  expect(sweeps(make([null, ['2026-11-23', 9, 12, 10], ['2026-11-30', 5, 5.5, 5.5]]), '2026-12-04')).toEqual([]);
  const young = { ...make([['2026-11-16', 10, 11, 10.5], ['2026-11-23', 9, 10.8, 10.2], ['2026-11-30', 5, 5.5, 5.5]]), since: '2026-11-25' };
  expect(sweeps(young, '2026-12-04')).toEqual([{ chip: 'PWL', tf: 'W', side: 'low', level: 10, extreme: 9, close: 10.2, start: '2026-11-23', end: '2026-11-29', partial: true }]);
});

test('no chip is a piece of another, so a filter by one chip never finds another', () => {
  SWEEP_CHIPS.forEach((a) => SWEEP_CHIPS.forEach((b) => { if (a !== b) expect(b.indexOf(a)).toBe(-1); }));
});

// the writer cases of the vector: the bars of each made-up symbol and the entry they must give (null = no entry)
const WRITER: Array<{ name: string; bars: Array<{ date: string; close: number }>; expected: unknown }> = [
  {"name":"borders: the month, the quarter and the year start on one date (2026-01-01), the last two weeks each lose a day to a holiday (2025-12-25, 2026-01-01), closes rounded to 4 decimals, ATH before each of the two months","bars":[{"date":"2023-06-15","close":50},{"date":"2024-03-11","close":80.12344},{"date":"2024-11-20","close":60},{"date":"2025-02-03","close":70},{"date":"2025-05-19","close":95},{"date":"2025-07-10","close":90},{"date":"2025-09-30","close":88},{"date":"2025-10-01","close":85},{"date":"2025-11-03","close":99.99996},{"date":"2025-11-28","close":97},{"date":"2025-12-01","close":96},{"date":"2025-12-12","close":101},{"date":"2025-12-15","close":91},{"date":"2025-12-22","close":93},{"date":"2025-12-23","close":94},{"date":"2025-12-24","close":92},{"date":"2025-12-26","close":95},{"date":"2025-12-29","close":96.5},{"date":"2025-12-30","close":98},{"date":"2025-12-31","close":97.25},{"date":"2026-01-02","close":99}],"expected":{"asOf":"2026-01-02","close":99,"since":"2023-06-15","D":[["2025-12-30",98,98,98],["2025-12-31",97.25,97.25,97.25],["2026-01-02",99,99,99]],"W":[["2025-12-15",91,91,91],["2025-12-22",92,95,95],["2025-12-29",96.5,99,99]],"M":[["2025-11-01",97,100,97],["2025-12-01",91,101,97.25],["2026-01-01",99,99,99]],"Q":[["2025-07-01",88,90,88],["2025-10-01",85,101,97.25],["2026-01-01",99,99,99]],"Y":[["2024-01-01",60,80.1234,60],["2025-01-01",70,101,97.25],["2026-01-01",99,99,99]],"ath":[[100,"2025-11-03"],[101,"2025-12-12"]]}},
  {"name":"young and thin: listed inside the previous month (a partial candle, kept), a week without bars (null), no bars before the listing (null), no ATH before the previous month (null)","bars":[{"date":"2026-02-17","close":10},{"date":"2026-02-18","close":10.5},{"date":"2026-02-27","close":9.8},{"date":"2026-03-02","close":10.2},{"date":"2026-03-03","close":10.4},{"date":"2026-03-16","close":10.1},{"date":"2026-03-18","close":10.3}],"expected":{"asOf":"2026-03-18","close":10.3,"since":"2026-02-17","D":[["2026-03-03",10.4,10.4,10.4],["2026-03-16",10.1,10.1,10.1],["2026-03-18",10.3,10.3,10.3]],"W":[["2026-03-02",10.2,10.4,10.4],null,["2026-03-16",10.1,10.3,10.3]],"M":[null,["2026-02-01",9.8,10.5,9.8],["2026-03-01",10.1,10.4,10.3]],"Q":[null,null,["2026-01-01",9.8,10.5,10.3]],"Y":[null,null,["2026-01-01",9.8,10.5,10.3]],"ath":[null,[10.5,"2026-02-18"]]}},
  {"name":"outside candle and ATH inside the current month: the previous week closes went under the low and over the high of the week before, the highest close of all is in the current month so both ATH values stay the older tie (the earliest date of two equal closes); input out of order, a repeated date (the last one read wins), a zero close and a bad date dropped","bars":[{"date":"2026-06-30","close":38},{"date":"2026-06-29","close":42.5},{"date":"2025-01-06","close":20},{"date":"2025-08-14","close":40},{"date":"2026-02-10","close":40},{"date":"2026-04-30","close":30},{"date":"2026-05-04","close":31},{"date":"2026-05-20","close":35},{"date":"2026-05-29","close":33},{"date":"2026-06-03","close":35.5},{"date":"2026-06-16","close":34},{"date":"2026-06-19","close":33},{"date":"2026-06-22","close":32},{"date":"2026-06-24","close":36},{"date":"2026-06-26","close":33.5},{"date":"2026-06-17","close":0},{"date":"06/18/2026","close":50},{"date":"2026-06-30","close":39}],"expected":{"asOf":"2026-06-30","close":39,"since":"2025-01-06","D":[["2026-06-26",33.5,33.5,33.5],["2026-06-29",42.5,42.5,42.5],["2026-06-30",39,39,39]],"W":[["2026-06-15",33,34,33],["2026-06-22",32,36,33.5],["2026-06-29",39,42.5,39]],"M":[["2026-04-01",30,30,30],["2026-05-01",31,35,33],["2026-06-01",32,42.5,39]],"Q":[null,["2026-01-01",40,40,40],["2026-04-01",30,42.5,39]],"Y":[null,["2025-01-01",20,40,40],["2026-01-01",30,42.5,39]],"ath":[[40,"2025-08-14"],[40,"2025-08-14"]]}},
  {"name":"two bars: an entry, the day before the previous one is null","bars":[{"date":"2026-12-03","close":5},{"date":"2026-12-04","close":5.5}],"expected":{"asOf":"2026-12-04","close":5.5,"since":"2026-12-03","D":[null,["2026-12-03",5,5,5],["2026-12-04",5.5,5.5,5.5]],"W":[null,null,["2026-11-30",5,5.5,5.5]],"M":[null,null,["2026-12-01",5,5.5,5.5]],"Q":[null,null,["2026-10-01",5,5.5,5.5]],"Y":[null,null,["2026-01-01",5,5.5,5.5]],"ath":[null,null]}},
  {"name":"one bar: no entry","bars":[{"date":"2026-12-04","close":5}],"expected":null},
];

test('vector: every writer case gives exactly the expected entry', () => {
  WRITER.forEach((c) => expect({ name: c.name, entry: candlesOf(c.bars) }).toEqual({ name: c.name, entry: c.expected as ReturnType<typeof candlesOf> }));
});

test('writer: the order of the bars, a repeated date and a bad bar change nothing', () => {
  const c = WRITER.find((x) => x.expected !== null)!;
  const noisy = c.bars.slice().reverse().concat([{ date: c.bars[0]!.date, close: c.bars[0]!.close }, { date: 'bad', close: 1 }, { date: '2020-01-01', close: 0 }]);
  expect(candlesOf(noisy)).toEqual(candlesOf(c.bars));
  expect(cleanEntry(candlesOf(c.bars), 'fidelity')).not.toBeNull();
});
