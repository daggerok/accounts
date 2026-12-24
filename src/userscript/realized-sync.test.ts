/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { CLOSED_LOTS_URL, CLOSED_POSITIONS_URL, type PageContext, type RealizedStore } from '../shared/realized';
import { CLOSED_POSITIONS } from '../shared/fixtures/closed-positions';
import { CLOSED_LOTS_HTML, lotsHtml } from '../shared/fixtures/closed-lots';
import { readRealized, type RealizedDeps } from './realized-sync';

// made-up accounts, symbols, cusips and amounts only (public repo)
const MINE = ['X00001111', 'X00002222', 'X00003333'];
const TODAY = '2026-12-18';
const ctx: PageContext = { pico: 'pico-demo', externalCustId: 'cust-demo', csrf: 'csrf-demo' };
const BOTH_YEARS: RealizedStore = { version: 1, at: 'T0', years: { '2025': {}, '2026': {} } };
type Call = { url: string; body: Record<string, unknown>; headers?: Record<string, string> };

// fake deps: every call recorded, the answers from the functions given
function fake(json: (body: Record<string, unknown>) => unknown, text: (body: Record<string, unknown>, n: number) => string) {
  const posts: Call[] = [];
  const texts: Call[] = [];
  const deps: RealizedDeps = {
    postJson: async (url, body, headers) => { posts.push({ url, body: body as Record<string, unknown>, headers }); return json(body as Record<string, unknown>); },
    postText: async (url, body, headers) => { texts.push({ url, body: body as Record<string, unknown>, headers }); return text(body as Record<string, unknown>, texts.length); },
    wait: async () => undefined,
  };
  return { deps, posts, texts };
}
const sums = (problems: Array<{ id: string }>) => problems.filter((p) => p.id === 'closed-lots-sum').length;

test('a run: one request for the year, the lots of each position, the token header on each request', async () => {
  const f = fake(() => CLOSED_POSITIONS, () => CLOSED_LOTS_HTML);
  const run = await readRealized(BOTH_YEARS, MINE, ctx, TODAY, 'T1', f.deps);
  f.posts.concat(f.texts).forEach((c) => expect(c.headers).toEqual({ 'x-csrf-token': 'csrf-demo' }));
  expect(f.posts.map((c) => [c.url, c.body.taxYear])).toEqual([[CLOSED_POSITIONS_URL, '2026']]);
  expect(f.texts.map((c) => [c.url, c.body.cusip])).toEqual([[CLOSED_LOTS_URL, '000000AA1'], [CLOSED_LOTS_URL, '000000BB2'], [CLOSED_LOTS_URL, '000000CC3']]);
  expect([run.years, run.positions, run.lotsRead, run.lotsLeft]).toEqual([[2026], 3, 3, 0]);
  // the fragment's lots are not the positions' numbers
  expect(sums(run.problems)).toBe(3);
  expect(run.problems.length).toBe(3);
});

test('nothing stored yet: the previous year first, then this one', async () => {
  const f = fake(() => CLOSED_POSITIONS, () => CLOSED_LOTS_HTML);
  const run = await readRealized(null, MINE, ctx, TODAY, 'T1', f.deps);
  expect(f.posts.map((c) => c.body.taxYear)).toEqual(['2025', '2026']);
  expect(Object.keys(run.store.years).sort()).toEqual(['2025', '2026']);
});

test('lots that add up to their position are kept with its print and raise nothing', async () => {
  const aaaa = lotsHtml([
    ['Nov-20-2026', 'Dec-18-2026', '1', '$40.00', '$40.00', '$50.50', '$50.50', '+$10.50', '--'],
    ['Jan-05-2025', 'Dec-18-2026', '2', '$60.00', '$30.00', '$80.00', '$40.00', '--', '+$20.00'],
  ]);
  const f = fake(() => CLOSED_POSITIONS, (body) => (body.cusip === '000000AA1' ? aaaa : CLOSED_LOTS_HTML));
  const run = await readRealized(BOTH_YEARS, MINE, ctx, TODAY, 'T1', f.deps);
  const p = run.store.years['2026']!.X00001111!.positions[0]!;
  expect(p.symbol).toBe('AAAA');
  expect(p.lots!.length).toBe(2);
  expect(p.lotsPrint).toBe('100|130.5|10.5|20');
  expect(sums(run.problems)).toBe(2); // BBBB and CCCC only
});

test('two pages of lots: both asked, the lots of both kept in order', async () => {
  const row = (q: string) => ['Nov-20-2026', 'Dec-18-2026', q, '$1.00', '$1.00', '$1.00', '$1.00', '$0.00', '--'];
  const f = fake(() => CLOSED_POSITIONS, (body) => lotsHtml([row(body.pageNum === 1 ? '1' : '2')], { next: '2', last: '2' }));
  const run = await readRealized(BOTH_YEARS, ['X00001111'], ctx, TODAY, 'T1', f.deps);
  expect(f.texts.filter((c) => c.body.cusip === '000000AA1').map((c) => c.body.pageNum)).toEqual([1, 2]);
  expect(run.store.years['2026']!.X00001111!.positions[0]!.lots!.map((l) => l.quantity)).toEqual([1, 2]);
});

test('at most 40 lots requests a run, the rest left for the next run', async () => {
  const empty = { val: '', disp: '--' };
  const rows = Array.from({ length: 45 }, (_, i) => ({ actNum: 'X00001111', rowType: 'POSITION', sym: { name: `D${i}`, desc: 'DEMO', cusip: `0000${100 + i}X1` }, cstBasCloPos: { val: 1, disp: '$1.00' }, proceedsAmt: { val: 1, disp: '$1.00' }, stGL: empty, ltGL: empty, totGLCloPos: empty, meta: { isEligibleForLots: true } }));
  const f = fake(() => ({ rowData: rows, actGroupData: {} }), () => CLOSED_LOTS_HTML);
  const run = await readRealized(BOTH_YEARS, ['X00001111'], ctx, TODAY, 'T1', f.deps);
  expect(f.texts.length).toBe(40);
  expect([run.lotsRead, run.lotsLeft]).toEqual([40, 5]);
});

test('a lots request that fails skips its position only', async () => {
  const f = fake(() => CLOSED_POSITIONS, (_body, n) => { if (n === 2) throw new Error('closedlots 500'); return CLOSED_LOTS_HTML; });
  const run = await readRealized(BOTH_YEARS, MINE, ctx, TODAY, 'T1', f.deps);
  expect(run.store.years['2026']!.X00001111!.positions[0]!.lots!.length).toBe(3);
  expect([run.lotsRead, run.lotsLeft]).toEqual([2, 1]);
});

test('a first position that always answers 500 does not block the others, and is asked again next time', async () => {
  const answer = (body: Record<string, unknown>): string => { if (body.cusip === '000000AA1') throw new Error('closedlots 500'); return CLOSED_LOTS_HTML; };
  const run = await readRealized(BOTH_YEARS, MINE, ctx, TODAY, 'T1', fake(() => CLOSED_POSITIONS, answer).deps);
  expect([run.lotsRead, run.lotsLeft]).toEqual([2, 1]);
  expect(run.store.years['2026']!.X00001111!.positions[0]!.lots).toBeUndefined();
  const f = fake(() => CLOSED_POSITIONS, answer);
  await readRealized(run.store, MINE, ctx, TODAY, 'T2', f.deps);
  expect(f.texts.map((c) => c.body.cusip)).toEqual(['000000AA1']);
});

test('three positions failing in a row end the lots of the run, an answer between them starts the count again', async () => {
  const empty = { val: '', disp: '--' };
  const rows = Array.from({ length: 8 }, (_, i) => ({ actNum: 'X00001111', rowType: 'POSITION', sym: { name: `D${i}`, desc: 'DEMO', cusip: `0000${100 + i}X1` }, cstBasCloPos: { val: 1, disp: '$1.00' }, proceedsAmt: { val: 1, disp: '$1.00' }, stGL: empty, ltGL: empty, totGLCloPos: empty, meta: { isEligibleForLots: true } }));
  const f = fake(() => ({ rowData: rows, actGroupData: {} }), (_body, n) => { if (n !== 3) throw new Error('closedlots 500'); return CLOSED_LOTS_HTML; });
  const run = await readRealized(BOTH_YEARS, ['X00001111'], ctx, TODAY, 'T1', f.deps);
  expect(f.texts.length).toBe(6); // two fail, one answers, three fail
  expect([run.lotsRead, run.lotsLeft]).toEqual([1, 7]);
});

test('a broken answer keeps the year as it was and asks no lots for it', async () => {
  const f = fake(() => null, () => CLOSED_LOTS_HTML);
  const run = await readRealized(BOTH_YEARS, MINE, ctx, TODAY, 'T1', f.deps);
  expect(run.problems.map((p) => `${p.level} ${p.id}`)).toEqual(['error closed-positions-shape']);
  expect(run.store.years).toEqual(BOTH_YEARS.years);
  expect(f.texts.length).toBe(0);
});

test('a second run with the same answers asks no lots', async () => {
  const first = await readRealized(BOTH_YEARS, MINE, ctx, TODAY, 'T1', fake(() => CLOSED_POSITIONS, () => CLOSED_LOTS_HTML).deps);
  const f = fake(() => CLOSED_POSITIONS, () => CLOSED_LOTS_HTML);
  const again = await readRealized(first.store, MINE, ctx, TODAY, 'T2', f.deps);
  expect(f.texts.length).toBe(0);
  expect(again.lotsLeft).toBe(0);
});
