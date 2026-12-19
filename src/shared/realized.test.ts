/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import {
  closedLotsRequest, closedPositionsRequest, contextHeaders, contextReady, isDash, longByDates, lotMoney, lotsMatch, lotsToRead, mergeRealized,
  parseClosedLots, parseClosedPositions, parseRealizedStore, positionPrint, realizedDue, realizedFromRows, realizedLotRows, realizedPositionRows,
  realizedYearsToRead, sameRealized, withLots, type PageContext, type RealizedAccount, type RealizedLot, type RealizedPosition, type RealizedStore,
} from './realized';
import { CLOSED_POSITIONS } from './fixtures/closed-positions';
import { CLOSED_LOTS_HTML, LOTS_HEADERS, LOTS_ROWS, lotsHtml } from './fixtures/closed-lots';
import { REALIZED_STORE } from './fixtures/realized-store';

const ctx: PageContext = { pico: 'pico-demo', externalCustId: 'cust-demo', csrf: 'csrf-demo' };
const ASKED = ['X00001111', 'X00002222', 'X00003333'];
// a deep copy of the fixture to change one thing
const answer = (): Record<string, any> => JSON.parse(JSON.stringify(CLOSED_POSITIONS));

const AAAA: RealizedPosition = { symbol: 'AAAA', description: 'AAAA DEMO CORP', cusip: '000000AA1', cost: 100, proceeds: 130.5, shortTerm: 10.5, longTerm: 20, total: 30.5 };
const BBBB: RealizedPosition = { symbol: 'BBBB', description: 'BBBB DEMO INC', cusip: '000000BB2', cost: 50, proceeds: 45, shortTerm: -5, longTerm: null, total: -5 };
const CCCC: RealizedPosition = { symbol: 'CCCC', description: 'CCCC DEMO ETF', cusip: '000000CC3', cost: 40, proceeds: 52.25, shortTerm: null, longTerm: 12.25, total: 12.25 };
const PARSED: Record<string, RealizedAccount> = {
  X00001111: { shortTerm: 5.5, longTerm: 20, total: 25.5, washShort: 2, washLong: null, positions: [AAAA, BBBB] },
  X00002222: { shortTerm: null, longTerm: 12.25, total: 12.25, washShort: null, washLong: null, positions: [CCCC] },
  X00003333: { shortTerm: null, longTerm: null, total: null, washShort: null, washLong: null, positions: [] },
};
const LOTS: RealizedLot[] = [
  { acquired: '2026-11-20', sold: '2026-12-18', quantity: 0.5, cost: 10, proceeds: 12.5, gain: 2.5, term: 'short' },
  { acquired: '2025-01-05', sold: '2026-12-18', quantity: 1000.25, cost: 1000, proceeds: 900, gain: -100, term: 'long' },
  { acquired: '2026-03-03', sold: '2026-12-18', quantity: 2, cost: 40, proceeds: 40, gain: 0, term: 'short' },
];

test('the context: ready only with all three values, the token goes in a header and never in a body', () => {
  expect(contextHeaders(ctx)).toEqual({ 'x-csrf-token': 'csrf-demo' });
  expect(contextReady(ctx)).toBe(true);
  expect(contextReady(null)).toBe(false);
  expect(contextReady({ ...ctx, csrf: '' })).toBe(false);
  expect(contextReady({ ...ctx, externalCustId: '' })).toBe(false);
  const bodies = JSON.stringify([closedPositionsRequest(['X00001111'], 2026, ctx), closedLotsRequest('X00001111', '000000AA1', 2026, '2026-12-18', 1, ctx)]);
  expect(bodies).not.toContain('csrf');
});

test('the request bodies, as the page sends them', () => {
  expect(closedPositionsRequest(['X00001111', 'X00002222'], 2026, ctx)).toEqual({ accts: ['X00001111', 'X00002222'], dateType: 'TAX_YEAR', taxYear: '2026', externalCustId: 'cust-demo', pico: 'pico-demo', settings: { filter: '', isUnadjusted: true }, ineligibleAccounts: [] });
  expect(closedLotsRequest('X00001111', '000000AA1', 2026, '2026-12-18', 1, ctx)).toEqual({ acctNum: 'X00001111', cusip: '000000AA1', startDate: '2026-01-01', endDate: '2026-12-18', isUnadjusted: true, pageNum: 1, pageSize: 500, pico: 'pico-demo', toggles: {} });
  const prev = closedLotsRequest('X00001111', '000000AA1', 2025, '2026-12-18', 2, ctx);
  expect([prev.startDate, prev.endDate, prev.pageNum]).toEqual(['2025-01-01', '2025-12-31', 2]);
});

test('parseClosedPositions: the fixture as accounts with their positions and totals', () => {
  const r = parseClosedPositions(CLOSED_POSITIONS, ASKED);
  expect(r.problems).toEqual([]);
  expect(r.accounts).toEqual(PARSED);
});

test('parseClosedPositions: totals from the ACCOUNT_TOTAL row when actGroupData has no entry', () => {
  const a = answer();
  delete a.actGroupData.X00002222;
  expect(parseClosedPositions(a, ASKED).accounts.X00002222).toEqual(PARSED.X00002222!);
});

test('parseClosedPositions: only the accounts asked for', () => {
  expect(Object.keys(parseClosedPositions(CLOSED_POSITIONS, ['X00001111']).accounts)).toEqual(['X00001111']);
});

test('parseClosedPositions: a wrong shape is one error and no accounts', () => {
  [null, { rowData: 'x' }].forEach((raw) => {
    const r = parseClosedPositions(raw, ASKED);
    expect(r.accounts).toEqual({});
    expect(r.problems.map((p) => `${p.level} ${p.id}`)).toEqual(['error closed-positions-shape']);
  });
});

test('parseClosedPositions: a row Fidelity says has no lots', () => {
  const a = answer();
  a.rowData[0].meta.isEligibleForLots = false;
  expect(parseClosedPositions(a, ASKED).accounts.X00001111!.positions[0]!.noLots).toBe(true);
});

test('parseClosedPositions: positions that do not add up to the account are one warning, the accounts still come', () => {
  const a = answer();
  a.rowData[0].stGL = { val: 11.5 };
  const r = parseClosedPositions(a, ASKED);
  expect(r.problems.map((p) => `${p.level} ${p.id}`)).toEqual(['warning closed-account-sum']);
  expect(r.problems[0]!.problem).not.toContain('X0000');
  expect(Object.keys(r.accounts)).toEqual(ASKED);
});

test('parseClosedPositions: a new row kind is one warning naming it, the positions stay', () => {
  const a = answer();
  a.rowData.push({ actNum: 'X00001111', rowType: 'SOMETHING_NEW' });
  const r = parseClosedPositions(a, ASKED);
  expect(r.problems.map((p) => `${p.level} ${p.id}`)).toEqual(['warning closed-positions-shape']);
  expect(r.problems[0]!.problem).toContain('SOMETHING_NEW');
  expect(r.accounts).toEqual(PARSED);
});

test('parseClosedPositions: a money cell that is not a number reads as null with one warning', () => {
  const a = answer();
  a.rowData[1].proceedsAmt = { val: '45' };
  const r = parseClosedPositions(a, ASKED);
  expect(r.accounts.X00001111!.positions[1]!.proceeds).toBeNull();
  expect(r.problems.map((p) => p.id)).toEqual(['closed-positions-money']);
});

test('parseClosedLots: the fixture as lots with its paging', () => {
  expect(parseClosedLots(CLOSED_LOTS_HTML)).toEqual({ lots: LOTS, nextPage: 1, lastPage: 1, problems: [] });
});

test('parseClosedLots: columns found by their header, in any order, th or td, or Fidelity\'s order without a header', () => {
  const moved = (cells: readonly string[]) => [cells[2]!].concat(cells.slice(0, 2), cells.slice(3));
  expect(parseClosedLots(lotsHtml(LOTS_ROWS.map(moved), { headers: moved(LOTS_HEADERS) })).lots).toEqual(LOTS);
  expect(parseClosedLots(lotsHtml(LOTS_ROWS, { headers: null })).lots).toEqual(LOTS);
  expect(parseClosedLots(lotsHtml(LOTS_ROWS, { headTag: 'td' })).lots).toEqual(LOTS);
});

test('parseClosedLots: the paging meta tags', () => {
  expect(parseClosedLots(lotsHtml(LOTS_ROWS, { next: '' })).nextPage).toBeNull();
  const two = parseClosedLots(lotsHtml(LOTS_ROWS, { next: '2', last: '2' }));
  expect([two.nextPage, two.lastPage]).toEqual([2, 2]);
});

test('parseClosedLots: any row it cannot read drops the page with one error', () => {
  const broken = (rows: string[][], opts = {}) => {
    const r = parseClosedLots(lotsHtml(rows, opts));
    expect(r.lots).toEqual([]);
    expect(r.problems.map((p) => `${p.level} ${p.id}`)).toEqual(['error closed-lots-shape']);
  };
  const first = (cells: string[]) => [cells].concat(LOTS_ROWS.slice(1));
  broken(first(LOTS_ROWS[0]!.slice(0, 7).concat(['--', '--'])));
  broken(first(LOTS_ROWS[0]!.slice(0, 7).concat(['+$2.50', '$1.00'])));
  broken(first(LOTS_ROWS[0]!.slice(0, 8)), { headers: null });
  broken(LOTS_ROWS, { headers: LOTS_HEADERS.slice(1) });
});

test('parseClosedLots: an empty answer is nothing, without a problem', () => {
  expect(parseClosedLots('')).toEqual({ lots: [], nextPage: null, lastPage: null, problems: [] });
});

test('lotMoney and isDash', () => {
  const cases: Array<[string, number | null]> = [['$1,234.56', 1234.56], ['+$0.34', 0.34], ['-$0.34', -0.34], ['\u2212$0.34', -0.34], ['($0.34)', -0.34], ['$0.00', 0], ['--', null], ['', null], ['n/a', null]];
  cases.forEach(([t, n]) => expect(lotMoney(t)).toBe(n));
  expect([isDash('--'), isDash(''), isDash('\u2014'), isDash('$0.00')]).toEqual([true, true, true, false]);
});

test('positionPrint and lotsMatch', () => {
  expect(positionPrint(AAAA)).toBe('100|130.5|10.5|20');
  expect(positionPrint(BBBB)).toBe('50|45|-5|');
  const lot = (cost: number, proceeds: number, gain: number, term: 'short' | 'long'): RealizedLot => ({ acquired: '2026-01-02', sold: '2026-12-18', quantity: 1, cost, proceeds, gain, term });
  expect(lotsMatch(AAAA, [lot(40, 50.5, 10.5, 'short'), lot(60, 80, 20, 'long')])).toBe(true);
  expect(lotsMatch(AAAA, [lot(40, 50.5, 10.5, 'short'), lot(60, 80, 19.99, 'long')])).toBe(false);
  expect(lotsMatch(BBBB, [lot(50, 45, -5, 'short')])).toBe(true);
  expect(lotsMatch(AAAA, [])).toBe(false);
});

test('mergeRealized: a new store, stored lots carried over, other logins kept', () => {
  expect(mergeRealized(null, '2026', PARSED, 'T1')).toEqual({ version: 1, at: 'T1', years: { '2026': PARSED } });
  const withA = (p: RealizedPosition): RealizedStore => ({ version: 1, at: 'T0', years: { '2026': { ...PARSED, X00001111: { ...PARSED.X00001111!, positions: [{ ...p, lots: LOTS, lotsPrint: '100|130.5|10.5|20' }, BBBB] } } } });
  const again = mergeRealized(withA(AAAA), '2026', PARSED, 'T2').years['2026']!.X00001111!.positions[0]!;
  expect([again.lots, again.lotsPrint]).toEqual([LOTS, '100|130.5|10.5|20']);
  const moved: Record<string, RealizedAccount> = { ...PARSED, X00001111: { ...PARSED.X00001111!, positions: [{ ...AAAA, proceeds: 131.5 }, BBBB] } };
  const changed = mergeRealized(withA(AAAA), '2026', moved, 'T2').years['2026']!.X00001111!.positions[0]!;
  expect([changed.proceeds, changed.lots, changed.lotsPrint]).toEqual([131.5, LOTS, '100|130.5|10.5|20']);
  const other: RealizedStore = { version: 1, at: 'T0', years: { '2026': { X00009999: PARSED.X00003333! } } };
  expect(Object.keys(mergeRealized(other, '2026', { X00001111: PARSED.X00001111! }, 'T1').years['2026']!).sort()).toEqual(['X00001111', 'X00009999']);
});

test('lotsToRead and withLots', () => {
  const s = mergeRealized(null, '2026', PARSED, 'T1');
  expect(lotsToRead(s, '2026', ['X00001111', 'X00002222'])).toEqual([{ account: 'X00001111', cusip: '000000AA1' }, { account: 'X00001111', cusip: '000000BB2' }, { account: 'X00002222', cusip: '000000CC3' }]);
  const read = withLots(s, '2026', 'X00001111', '000000AA1', LOTS);
  expect(lotsToRead(read, '2026', ['X00001111', 'X00002222'])).toEqual([{ account: 'X00001111', cusip: '000000BB2' }, { account: 'X00002222', cusip: '000000CC3' }]);
  expect(read.years['2026']!.X00001111!.positions[0]!.lotsPrint).toBe('100|130.5|10.5|20');
  expect(lotsToRead(s, '2026', ['X00002222'])).toEqual([{ account: 'X00002222', cusip: '000000CC3' }]);
  const none = mergeRealized(null, '2026', { X00001111: { ...PARSED.X00001111!, positions: [{ ...AAAA, noLots: true }] } }, 'T1');
  expect(lotsToRead(none, '2026', ['X00001111'])).toEqual([]);
});

test('realizedYearsToRead: the current year always, the previous one once and in the filing season', () => {
  expect(realizedYearsToRead('2026-12-18', [])).toEqual([2025, 2026]);
  expect(realizedYearsToRead('2026-12-18', ['2025', '2026'])).toEqual([2026]);
  expect(realizedYearsToRead('2027-02-01', ['2026'])).toEqual([2026, 2027]);
  expect(realizedYearsToRead('2027-05-01', ['2026', '2027'])).toEqual([2027]);
});

test('realizedDue: the tax summary rule, or lots pending 5 minutes after the last read', () => {
  const t = (hm: string): number => Date.parse(`2026-12-18T${hm}:00Z`);
  expect(realizedDue(null, null, false, t('15:00'))).toBe(true);
  expect(realizedDue(t('15:00'), t('15:01'), false, t('15:03'))).toBe(false);
  expect(realizedDue(t('15:00'), t('15:01'), false, t('15:06'))).toBe(true);
  expect(realizedDue(t('15:00'), t('14:00'), false, t('15:30'))).toBe(false);
  expect(realizedDue(t('15:00'), t('14:00'), true, t('15:06'))).toBe(true);
  expect(realizedDue(t('15:00'), t('14:00'), true, t('15:03'))).toBe(false);
  expect(realizedDue(t('15:00'), t('14:00'), false, t('16:00'))).toBe(true);
});

test('longByDates: the holding starts the day after the purchase', () => {
  const cases: Array<[string, string, boolean | null]> = [
    ['2025-12-18', '2026-12-18', false], ['2025-12-18', '2026-12-19', true], ['2024-02-29', '2025-02-28', false], ['2024-02-29', '2025-03-01', true],
    ['2024-02-28', '2025-02-28', false], ['2024-02-28', '2025-03-01', true], ['2023-02-28', '2024-02-29', false], ['2023-02-28', '2024-03-01', true], ['', '2026-01-01', null],
  ];
  cases.forEach(([a, s, want]) => expect(longByDates(a, s)).toBe(want));
});

test('parseRealizedStore and sameRealized', () => {
  expect(parseRealizedStore(JSON.stringify(REALIZED_STORE))).toEqual(REALIZED_STORE);
  expect(parseRealizedStore('{"version":2}')).toBeNull();
  expect(parseRealizedStore('x')).toBeNull();
  expect(parseRealizedStore(null)).toBeNull();
  expect(parseRealizedStore(JSON.stringify({ version: 1, at: 'T', years: { '2026': { X00001111: { positions: 'x' } } } }))).toBeNull();
  expect(sameRealized(REALIZED_STORE, { ...REALIZED_STORE, at: 'later' })).toBe(true);
  const changed = withLots(REALIZED_STORE, '2026', 'X00002222', '000000CC3', [{ ...REALIZED_STORE.years['2026']!.X00002222!.positions[0]!.lots![0]!, gain: 12.5 }]);
  expect(sameRealized(REALIZED_STORE, changed)).toBe(false);
});

test('the two tabs read back as the store', () => {
  const s = REALIZED_STORE;
  const rows = realizedPositionRows(s);
  const lots = realizedLotRows(s);
  expect([rows.length, lots.length]).toEqual([5, 4]);
  expect(rows.map((r) => `${r.account} ${r.rowKind} ${r.symbol}`)).toEqual(['X00001111 position AAAA', 'X00001111 position BBBB', 'X00001111 account_total ', 'X00002222 position CCCC', 'X00002222 account_total ']);
  expect(realizedFromRows(rows, lots, s.at)).toEqual(s);
  const bare = mergeRealized(null, '2026', PARSED, 'T1');
  const bareRows = realizedPositionRows(bare);
  expect([bareRows.length, realizedLotRows(bare).length]).toEqual([6, 0]);
  expect(realizedFromRows(bareRows, [], 'T1')).toEqual(bare);
});
