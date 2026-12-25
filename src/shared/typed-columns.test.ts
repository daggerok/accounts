/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, setSystemTime, test } from 'bun:test';
import { ALL_TYPES, activeFilters, cellTest, cleanFilters, cleanTypes, columnTypes, compile, detectType, filterRows, isoDates, nextSort, perYear, sortRows, withFilter, withType, type ColumnType, type TypedColumn } from './typed-columns';

// made-up rows
interface Row { sym: string; price?: number; yld?: number; ex?: string; freq?: string; cap?: number; note?: string }
const ROWS: Row[] = [
  { sym: 'AAAA', price: 400, yld: 2.5, ex: 'Dec-12-2026', freq: 'Quarterly', cap: 234930000000, note: 'Energy' },
  { sym: 'BBBB', price: 80.5, yld: 11.25, ex: 'Nov-30-2026', freq: 'Monthly', cap: 5200000, note: 'Real Estate' },
  { sym: 'CCCC', price: 1250, yld: 0.4, ex: 'Jan-05-2027', freq: 'Annually', note: 'energy services' },
  { sym: 'DDDD', freq: 'Semi-annually', cap: 91000000000 },
  { sym: 'EEEE', price: 9.99, yld: 5, ex: 'Dec-01-2026', freq: 'Monthly', cap: 700000000, note: '--' },
];
const usd = (n?: number) => (n === undefined ? '--' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
const C: Record<string, TypedColumn<Row>> = {
  sym: { key: 'sym', text: (r) => r.sym },
  price: { key: 'price', text: (r) => usd(r.price), value: (r) => r.price },
  yld: { key: 'yld', text: (r) => (r.yld === undefined ? '--' : `${r.yld.toFixed(2)}%`), value: (r) => r.yld },
  ex: { key: 'ex', text: (r) => r.ex ?? '--' },
  freq: { key: 'freq', text: (r) => r.freq ?? '' },
  cap: { key: 'cap', text: (r) => (r.cap === undefined ? '--' : `$${(r.cap / 1e9).toFixed(2)}B`), value: (r) => r.cap },
  note: { key: 'note', text: (r) => r.note ?? '' },
};
const COLS = Object.keys(C).map((k) => C[k]!);
const TYPES = columnTypes(COLS, ROWS).types;
const NOW = Date.UTC(2026, 10, 24);
const syms = (rows: Row[]) => rows.map((r) => r.sym).join(' ');
const keep = (key: string, filter: string) => syms(filterRows(ROWS, COLS, TYPES, { [key]: filter }, NOW));

test('types are detected from the cell texts: money, percent, the Fidelity date, frequency, text', () => {
  expect(TYPES).toEqual({ sym: 'string', price: 'currency', yld: 'percent', ex: 'date', freq: 'frequency', cap: 'currency', note: 'string' });
  expect(detectType(['1', '2.5', '-3', '--'])).toBe('number');
  expect(detectType(['2026-12-12', '2027-01-05'])).toBe('date');
  expect(detectType(['Monthly', 'Quarterly', 'Semi-annually', 'Annually', 'n/a'])).toBe('frequency');
  expect(detectType([])).toBe('string');
  expect(detectType(['--', ''])).toBe('string');
  // 80% of the filled cells must agree, as in the engine
  expect(detectType(['Monthly', 'Monthly', 'Monthly', 'Monthly', 'other'])).toBe('frequency');
  expect(detectType(['Monthly', 'Monthly', 'Monthly', 'other', 'words'])).toBe('string');
  expect(detectType(['$1.00', '$2.00', '$3.00', 'x', 'y'])).toBe('string');
  expect(isoDates('>Dec-01-2026 <jan-5-2027, Foo-01-2026')).toBe('>2026-12-01 <2027-01-05, Foo-01-2026');
});

test('a type set by the owner wins, the detected one is kept next to it', () => {
  const t = columnTypes(COLS, ROWS, { note: 'frequency' });
  expect(t.types.note).toBe('frequency');
  expect(t.detected.note).toBe('string');
});

test('payment frequency sorts by payments a year: desc from monthly to annually, asc the reverse, empty last', () => {
  expect([perYear('Monthly'), perYear('Quarterly'), perYear('Semi-annually'), perYear('Annually')]).toEqual([12, 4, 2, 1]);
  expect(perYear('Semi-Annual')).toBe(2);
  expect(Number.isNaN(perYear('sometimes'))).toBe(true);
  const rows = ROWS.concat({ sym: 'NONE' });
  expect(syms(sortRows(rows, C.freq!, 'frequency', -1))).toBe('BBBB EEEE AAAA DDDD CCCC NONE');
  expect(syms(sortRows(rows, C.freq!, 'frequency', 1))).toBe('CCCC DDDD AAAA BBBB EEEE NONE');
  // as text it was alphabetical: Annually, Monthly, Quarterly, Semi-annually
  expect(syms(sortRows(ROWS, C.freq!, 'string', 1))).toBe('CCCC BBBB EEEE AAAA DDDD');
});

test('numbers, money, percents and dates sort by value, empty cells last in both directions, ties keep their order', () => {
  expect(syms(sortRows(ROWS, C.price!, TYPES.price!, -1))).toBe('CCCC AAAA BBBB EEEE DDDD');
  expect(syms(sortRows(ROWS, C.price!, TYPES.price!, 1))).toBe('EEEE BBBB AAAA CCCC DDDD');
  expect(syms(sortRows(ROWS, C.cap!, TYPES.cap!, -1))).toBe('AAAA DDDD EEEE BBBB CCCC');
  expect(syms(sortRows(ROWS, C.ex!, TYPES.ex!, 1))).toBe('BBBB EEEE AAAA CCCC DDDD');
  expect(syms(sortRows(ROWS, C.ex!, TYPES.ex!, -1))).toBe('CCCC AAAA EEEE BBBB DDDD');
  expect(syms(sortRows(ROWS, C.note!, 'string', 1))).toBe('AAAA CCCC BBBB DDDD EEEE'); // any case, "--" is empty
  expect(syms(sortRows(ROWS, C.note!, 'string', -1))).toBe('BBBB CCCC AAAA DDDD EEEE');
  // a number column without the exact value reads its text
  expect(syms(sortRows(ROWS, { key: 'p', text: C.price!.text }, 'currency', -1))).toBe('CCCC AAAA BBBB EEEE DDDD');
});

test('number, money and percent filters: comparisons, ranges, suffixes, $, empty', () => {
  expect(keep('price', '>100')).toBe('AAAA CCCC');
  expect(keep('price', '>$1000')).toBe('CCCC');
  expect(keep('price', '>1K')).toBe('CCCC');
  expect(keep('price', '>$1,000')).toBe('CCCC'); // a comma between digit groups is part of the number
  expect(keep('price', '$1,000..$2,500')).toBe('CCCC');
  expect(keep('price', '400, 1250')).toBe('AAAA CCCC'); // with a space it is OR
  expect(keep('price', '50..100,300..500')).toBe('AAAA BBBB'); // two ranges
  expect(keep('price', '>=80.5 <=400')).toBe('AAAA BBBB');
  expect(keep('price', '<10, >1000')).toBe('CCCC EEEE');
  expect(keep('price', '50..500')).toBe('AAAA BBBB');
  expect(keep('price', '?')).toBe('DDDD');
  expect(keep('price', '!?')).toBe('AAAA BBBB CCCC EEEE');
  expect(keep('cap', '>1B')).toBe('AAAA DDDD');
  expect(keep('cap', '..700M')).toBe('BBBB EEEE');
  expect(keep('yld', '>5')).toBe('BBBB');
  expect(keep('yld', '>=5%')).toBe('BBBB EEEE');
  expect(keep('yld', '!>5')).toBe('AAAA CCCC DDDD EEEE'); // an empty cell passes a negated condition
});

test('date filters take ISO and the Fidelity form, whole months and ranges', () => {
  expect(keep('ex', '>2026-12-01')).toBe('AAAA CCCC');
  expect(keep('ex', '>Dec-01-2026')).toBe('AAAA CCCC');
  expect(keep('ex', '>=Dec-01-2026')).toBe('AAAA CCCC EEEE');
  expect(keep('ex', '2026-12')).toBe('AAAA EEEE');
  expect(keep('ex', '2026-11..2026-12')).toBe('AAAA BBBB EEEE');
  expect(keep('ex', 'today.. <2027')).toBe('AAAA BBBB EEEE');
  expect(keep('ex', '+1m..')).toBe('CCCC');
});

test('frequency filters take words, their starts, or payments a year', () => {
  expect(keep('freq', 'monthly')).toBe('BBBB EEEE');
  expect(keep('freq', 'Monthly, quarterly')).toBe('AAAA BBBB EEEE');
  expect(keep('freq', '!monthly')).toBe('AAAA CCCC DDDD');
  expect(keep('freq', '>=quarterly')).toBe('AAAA BBBB EEEE');
  expect(keep('freq', '<4')).toBe('CCCC DDDD');
  expect(keep('freq', 'semi')).toBe('DDDD');
  expect(keep('freq', 'semi-annually, ann')).toBe('CCCC DDDD');
  expect(keep('freq', '1..2')).toBe('CCCC DDDD');
  expect(compile('sometimes', 'frequency')).toEqual({ ok: false, error: 'cannot read "sometimes" as payment frequency' });
});

test('text filters: contains in any case, space is AND, comma is OR, ! is NOT, quotes keep a phrase', () => {
  expect(keep('note', 'energy')).toBe('AAAA CCCC');
  expect(keep('note', 'ENERGY services')).toBe('CCCC');
  expect(keep('note', 'estate, services')).toBe('BBBB CCCC');
  expect(keep('note', '!energy')).toBe('BBBB DDDD EEEE');
  expect(keep('note', '"real estate"')).toBe('BBBB');
  expect(keep('note', '=energy')).toBe('AAAA');
  expect(keep('note', '?')).toBe('DDDD EEEE');
});

test('filters of several columns all apply; one that cannot be read is ignored and says why', () => {
  expect(syms(filterRows(ROWS, COLS, TYPES, { freq: 'monthly', price: '<50' }, NOW))).toBe('EEEE');
  expect(syms(filterRows(ROWS, COLS, TYPES, { price: 'abc', freq: 'monthly' }, NOW))).toBe('BBBB EEEE');
  expect(compile('abc', 'currency')).toEqual({ ok: false, error: 'cannot read "abc" as money' });
  expect(compile('  ', 'string')).toBeNull();
  expect(filterRows(ROWS, COLS, TYPES, {})).toBe(ROWS);
  expect(activeFilters({ a: '>1', b: ' ', c: 'x' })).toBe(2);
});

test('header rules: sort direction, a filter set and removed, the type cycle, saved values cleaned', () => {
  expect(nextSort(null, 'note', 'string')).toEqual({ key: 'note', dir: 1 });
  expect(nextSort({ key: 'note', dir: 1 }, 'note', 'string')).toEqual({ key: 'note', dir: -1 });
  expect(nextSort({ key: 'note', dir: 1 }, 'price', 'currency')).toEqual({ key: 'price', dir: -1 });
  expect(nextSort({ key: 'note', dir: 1 }, 'freq', 'frequency')).toEqual({ key: 'freq', dir: -1 }); // monthly first
  expect(withFilter({ a: '1' }, 'b', '>2')).toEqual({ a: '1', b: '>2' });
  expect(withFilter({ a: '1', b: '>2' }, 'a', ' ')).toEqual({ b: '>2' });
  expect(withType({}, 'a', 'string', 'string', false)).toEqual({ a: 'number' });
  expect(withType({ a: 'time' }, 'a', 'time', 'string', false)).toEqual({ a: 'frequency' });
  expect(withType({ a: 'frequency' }, 'a', 'frequency', 'string', false)).toEqual({}); // round the cycle: detected again
  expect(withType({ a: 'date' }, 'a', 'date', 'number', true)).toEqual({});
  expect(ALL_TYPES).toHaveLength(8);
  expect(cleanFilters({ a: '>1', b: '', c: 3 })).toEqual({ a: '>1' });
  expect(cleanTypes({ a: 'percent', b: 'x' })).toEqual({ a: 'percent' });
});

test('a column may say its type when its text cannot: a duration is not a time of day', () => {
  const rows = [{ s: 40 }, { s: 750 }];
  const text = (r: { s: number }) => `${Math.floor(r.s / 60)}:${String(r.s % 60).padStart(2, '0')}`;
  expect(columnTypes([{ key: 'ago', text }], rows).types.ago).toBe('time');
  expect(columnTypes([{ key: 'ago', text, value: (r) => r.s, type: 'number' }], rows).types.ago).toBe('number');
  // a type picked in the head still wins
  expect(columnTypes([{ key: 'ago', text, value: (r) => r.s, type: 'number' }], rows, { ago: 'string' }).types.ago).toBe('string');
});

test('every example of the filter help and every placeholder is a filter its type accepts', async () => {
  const { TYPE_HELP, TYPE_PLACEHOLDERS } = await import('./typed-columns');
  const bad: string[] = [];
  ALL_TYPES.forEach((type) => {
    TYPE_HELP[type].slice(1).map((line) => line.slice(0, line.indexOf(' - '))).concat(TYPE_PLACEHOLDERS[type]).forEach((example) => {
      if (!compile(example, type)?.ok) bad.push(`${type}: ${example}`);
    });
  });
  expect(bad).toEqual([]);
});

test('the examples of the help do what their line says: a space is AND, a comma is OR, ! is NOT', () => {
  const kept = (f: string, type: ColumnType, values: string[]) => filterRows(values, [{ key: 'v', text: (r: string) => r }], { v: type }, { v: f });
  expect(kept('>10 <50', 'number', ['5', '30', '60'])).toEqual(['30']);
  // a range includes both ends, the AND of two strict comparisons excludes them (owner 2026-12-08: 10..50 is the short form)
  expect(kept('10..50', 'number', ['5', '10', '30', '50', '60'])).toEqual(['10', '30', '50']);
  expect(kept('>10 <50', 'number', ['10', '30', '50'])).toEqual(['30']);
  expect(kept('10..15', 'percent', ['9.9%', '10%', '15%', '15.1%'])).toEqual(['10%', '15%']);
  expect(kept('09:30..16:00', 'time', ['09:29', '09:30', '16:00', '16:01'])).toEqual(['09:30', '16:00']);
  // > before the start or < before the end leaves that end out (owner 2026-12-08: ">5..9 ... more than 5 to 9 including or ..<6 ... until 6")
  expect(kept('>5..9', 'number', ['4', '5', '5.5', '9', '9.5'])).toEqual(['5.5', '9']);
  expect(kept('..<6', 'number', ['5', '5.99', '6'])).toEqual(['5', '5.99']);
  expect(kept('>5..<9', 'number', ['5', '6', '9'])).toEqual(['6']);
  expect(kept('>2..12', 'frequency', ['Semi-annually', 'Quarterly', 'Monthly'])).toEqual(['Quarterly', 'Monthly']);
  // a trailing + or - is an open range with its end included (owner 2026-12-08: 10+ = 10.., 10- = ..10)
  const nums = ['9', '10', '10.5', '11', '12'];
  expect(kept('10+', 'number', nums)).toEqual(['10', '10.5', '11', '12']);
  expect(kept('10-', 'number', nums)).toEqual(['9', '10']);
  expect(kept('10+ 11-', 'number', nums)).toEqual(['10', '10.5', '11']);
  expect(kept('10+, 11-', 'number', nums)).toEqual(nums);
  expect(kept('10-, 11+', 'number', nums)).toEqual(['9', '10', '11', '12']);
  expect(kept('<10,>11', 'number', nums)).toEqual(['9', '12']);
  // and, && = a space (AND), or, || = a comma (OR) between conditions (owner 2026-12-08)
  expect(kept('10+ and 11-', 'number', nums)).toEqual(['10', '10.5', '11']);
  expect(kept('10- or 11+', 'number', nums)).toEqual(['9', '10', '11', '12']);
  expect(kept('<10 || >11', 'number', nums)).toEqual(['9', '12']);
  expect(kept('apple && pie', 'string', ['apple pie', 'apple tart'])).toEqual(['apple pie']);
  expect(kept('monthly OR quarterly', 'frequency', ['Monthly', 'Quarterly', 'Annually'])).toEqual(['Monthly', 'Quarterly']);
  expect(kept('1B+', 'currency', ['$900M', '$1B', '$2B'])).toEqual(['$1B', '$2B']);
  expect(kept('2024-06+', 'date', ['2024-05-31', '2024-06-01'])).toEqual(['2024-06-01']);
  expect(kept('4+', 'frequency', ['Semi-annually', 'Quarterly', 'Monthly'])).toEqual(['Quarterly', 'Monthly']);
  expect(kept('<10,>50', 'number', ['5', '30', '60'])).toEqual(['5', '60']);
  expect(kept('!10..50', 'number', ['30', '60'])).toEqual(['60']);
  expect(kept('<10,>50', 'currency', ['$5.00', '$30.00', '$60.00'])).toEqual(['$5.00', '$60.00']);
  expect(kept('<0,>10', 'percent', ['-1%', '5%', '11%'])).toEqual(['-1%', '11%']);
  expect(kept('2024-01,2024-03', 'date', ['2024-03-05', '2024-02-05', '2024-01-09'])).toEqual(['2024-03-05', '2024-01-09']);
  expect(kept('<09:30,>16:00', 'time', ['09:00', '12:00', '17:00'])).toEqual(['09:00', '17:00']);
  expect(kept('monthly,quarterly', 'frequency', ['Monthly', 'Quarterly', 'Annually'])).toEqual(['Monthly', 'Quarterly']);
  expect(kept('apple,pear', 'string', ['pear tart', 'plum', 'apple'])).toEqual(['pear tart', 'apple']);
  expect(kept('apple pie', 'string', ['apple pie', 'apple tart'])).toEqual(['apple pie']);
});

test('a text column with its own rank sorts by it, smaller first in A to Z; empty cells stay last', () => {
  const rows = [{ t: 'PWL', r: -6 }, { t: '', r: 0 }, { t: 'ATH PWL', r: -7782 }, { t: 'PMH', r: -36 }];
  const col: TypedColumn<{ t: string; r: number }> = { key: 'x', text: (row) => row.t, rank: (row) => row.r };
  expect(sortRows(rows, col, 'string', 1).map((row) => row.t)).toEqual(['ATH PWL', 'PMH', 'PWL', '']);
  expect(sortRows(rows, col, 'string', -1).map((row) => row.t)).toEqual(['PWL', 'PMH', 'ATH PWL', '']);
  // without a rank: the letters
  expect(sortRows(rows, { key: 'x', text: (row) => row.t }, 'string', 1).map((row) => row.t)).toEqual(['ATH PWL', 'PMH', 'PWL', '']);
});

// word columns: an allowed list keeps a numeric override out (owner 2026-12-11, Positions Frequency and Type)
test('allowed types: a saved or picked numeric type is ignored, the badge cycles inside the set', () => {
  type R = { f: string; t: string; q: string };
  const rows: R[] = [{ f: 'Monthly', t: 'ETF', q: 'Qualified' }, { f: 'Quarterly', t: 'Equity', q: 'Ordinary' }, { f: 'Monthly', t: 'ETF', q: 'Qualified' }];
  const cols: TypedColumn<R>[] = [
    { key: 'f', text: (r) => r.f, allowed: ['string', 'frequency'] },
    { key: 't', text: (r) => r.t, allowed: ['string'] },
    { key: 'q', text: (r) => r.q },
  ];
  const bad = { f: 'currency', t: 'percent', q: 'currency' } as const;
  const { types, detected } = columnTypes(cols, rows, bad);
  expect(types).toEqual({ f: 'frequency', t: 'string', q: 'currency' }); // the column without a list still takes its override
  expect(detected).toEqual({ f: 'frequency', t: 'string', q: 'string' });
  // an allowed override still works
  expect(columnTypes(cols, rows, { f: 'string' }).types.f).toBe('string');
  // the badge: frequency -> string -> frequency; a one-type column stays; no list = the whole cycle
  expect(withType({}, 'f', 'frequency', 'frequency', false, ['string', 'frequency'])).toEqual({ f: 'string' });
  expect(withType({ f: 'string' }, 'f', 'string', 'frequency', false, ['string', 'frequency'])).toEqual({});
  expect(withType({}, 't', 'string', 'string', false, ['string'])).toEqual({});
  expect(withType({}, 'q', 'string', 'string', false)).toEqual({ q: 'number' });
});

// buy criteria (plan buy-scorecards A1): the strict N/A rule of the "N/A" switch rests on these three
test('number filter on an empty cell: >0 drops it, >0,? keeps it, ">0, ?" with a space is recorded', () => {
  type R = { n: string; v: number | undefined };
  const rows: R[] = [{ n: 'a', v: 1 }, { n: 'b', v: undefined }, { n: 'c', v: -1 }, { n: 'd', v: 0 }];
  const col: TypedColumn<R> = { key: 'v', text: (r) => (r.v === undefined ? '' : String(r.v)), value: (r) => r.v };
  const kept = (f: string) => filterRows(rows, [col], { v: 'number' }, { v: f }).map((r) => r.n);
  expect(kept('>0')).toEqual(['a']);
  expect(kept('>0,?')).toEqual(['a', 'b']);
  // recorded 2026-12-11: a space after the comma is tolerated, the result is the same as without it
  expect(kept('>0, ?')).toEqual(['a', 'b']);
});

test('cellTest: a hit as the header filter says, and whether the cell has no value (the screens read the two apart)', () => {
  type V = { v?: number };
  const col: TypedColumn<V> = { key: 'v', text: (r) => (r.v === undefined ? '--' : String(r.v)), value: (r) => r.v };
  const gt8 = compile('>8', 'number');
  const empty = compile('?', 'number');
  if (!gt8 || !gt8.ok || !empty || !empty.ok) throw new Error('the filters must compile');
  expect(cellTest(col, 'number', gt8.test, { v: 9 })).toEqual({ hit: true, empty: false });
  expect(cellTest(col, 'number', gt8.test, { v: 3 })).toEqual({ hit: false, empty: false });
  expect(cellTest(col, 'number', gt8.test, {})).toEqual({ hit: false, empty: true });
  expect(cellTest(col, 'number', empty.test, {})).toEqual({ hit: true, empty: true });
  const word = compile('energy', 'string');
  if (!word || !word.ok) throw new Error('the filter must compile');
  expect(cellTest(C.note!, 'string', word.test, ROWS[0]!)).toEqual({ hit: true, empty: false });
  expect(cellTest(C.note!, 'string', word.test, ROWS[3]!)).toEqual({ hit: false, empty: true });
});

test('today and yesterday are the days of the browser clock, not of UTC', () => {
  const zone = process.env.TZ;
  const dates: TypedColumn<string>[] = [{ key: 'v', text: (r) => r }];
  const kept = (f: string) => filterRows(['2026-12-06', '2026-12-07', '2026-12-08'], dates, { v: 'date' }, { v: f });
  try {
    process.env.TZ = 'America/New_York';
    // 20:30 on December 7 in New York is already December 8 in UTC
    setSystemTime(new Date('2026-12-08T01:30:00Z'));
    expect(kept('today')).toEqual(['2026-12-07']);
    expect(kept('yesterday')).toEqual(['2026-12-06']);
    setSystemTime(new Date('2026-12-07T15:00:00Z'));
    expect(kept('today')).toEqual(['2026-12-07']);
    // east of UTC the other way round: 08:00 on December 8 in Tokyo is still December 7 in UTC
    process.env.TZ = 'Asia/Tokyo';
    setSystemTime(new Date('2026-12-07T23:00:00Z'));
    expect(kept('today')).toEqual(['2026-12-08']);
  } finally {
    setSystemTime();
    if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
  }
});

test('-1m and -1y stop at the last day of a shorter month', () => {
  const kept = (f: string, now: number, values: string[]) => filterRows(values, [{ key: 'v', text: (r: string) => r }], { v: 'date' }, { v: f }, now);
  const march = Date.UTC(2026, 2, 31, 12);
  expect(kept('-1m', march, ['2026-02-27', '2026-02-28', '2026-03-03'])).toEqual(['2026-02-28']);
  expect(kept('-1m..', march, ['2026-02-27', '2026-02-28', '2026-03-02'])).toEqual(['2026-02-28', '2026-03-02']);
  expect(kept('+1m', Date.UTC(2026, 11, 31), ['2027-01-30', '2027-01-31'])).toEqual(['2027-01-31']);
  expect(kept('-13m', march, ['2025-02-28', '2025-03-03'])).toEqual(['2025-02-28']);
  expect(kept('-1y', Date.UTC(2028, 1, 29), ['2027-02-28', '2027-03-01'])).toEqual(['2027-02-28']);
  expect(kept('-1m', Date.UTC(2026, 6, 15), ['2026-06-14', '2026-06-15'])).toEqual(['2026-06-15']);
});

test('scientific notation is a number, a CUSIP with an E is text', () => {
  const kept = (f: string) => filterRows(['9.28E-7', '-3.1e-05', '0.5', '1.2e+3'], [{ key: 'v', text: (r: string) => r }], { v: 'number' }, { v: f });
  expect(kept('<0.01')).toEqual(['9.28E-7', '-3.1e-05']);
  expect(kept('>1,000')).toEqual(['1.2e+3']);
  expect(detectType(['11111E100', '22222E203', '3333E1104'])).toBe('string'); // made-up
});

test('a regular expression with g or y matches every row, not every second one', () => {
  const rows = ['Apple one', 'Apple two', 'Apple three', 'plum'];
  const kept = (f: string) => filterRows(rows, [{ key: 'v', text: (r: string) => r }], { v: 'string' }, { v: f });
  ['/apple/', '/apple/g', '/apple/y', '/Apple/gi'].forEach((f) => expect(kept(f)).toEqual(rows.slice(0, 3)));
});
