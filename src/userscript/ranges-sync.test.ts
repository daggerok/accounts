/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { STOCK_SCREENER_URL } from '../shared/beta';
import { CHART_URL } from '../shared/chart';
import type { Dataset, Position } from '../shared/model';
import type { SymbolCandles } from '../shared/price-candles';
import type { SymbolRanges } from '../shared/price-ranges';
import { RANGES_BATCH, rangeSymbols, rangesAllowed, rangesDue, rangesRequest, readRanges, type RangesRequest } from './ranges-sync';

// made-up symbols and prices only (public repo)
const pos = (kind: Position['kind'], symbol: string, securityType?: string, securitySubType?: string): Position => ({ account: 'X1', kind, symbol, description: '', securityType, securitySubType, fields: {} });
const ds = (positions: Position[], rangesAt?: string): Dataset => ({ version: 1, builtAt: 't', asOf: null, accounts: [], positions, warnings: [], rangesAt });

test('only the price history GET is allowed; anything else is refused before it leaves', async () => {
  expect(rangesAllowed('GET', `${CHART_URL}?symbols=AAAAX&callback=cb`)).toBe(true);
  const refused: Array<[string, string]> = [
    ['POST', `${CHART_URL}?a=1`],
    ['GET', CHART_URL],
    ['POST', STOCK_SCREENER_URL],
    ['GET', 'https://fastquote.fidelity.com.example.com/service/marketdata/historical/chart/json?a=1'],
    ['GET', 'https://digital.fidelity.com/ftgw/digital/portfolio/api/positions?a=1'],
  ];
  refused.forEach(([m, u]) => expect(rangesAllowed(m, u)).toBe(false));
  let sent = 0;
  const req = rangesRequest(async () => { sent++; return new Response('cb({})'); });
  await expect(req('https://digital.fidelity.com/ftgw/digital/trade/api/order')).rejects.toThrow('not allowed');
  await expect(req(STOCK_SCREENER_URL)).rejects.toThrow('not allowed');
  expect(sent).toBe(0);
  const seen: Array<RequestInit | undefined> = [];
  expect(await rangesRequest(async (_url, init) => { seen.push(init); return new Response('cb({})'); })(`${CHART_URL}?a=1`)).toBe('cb({})');
  expect(seen[0]).toMatchObject({ method: 'GET' });
  expect(seen[0]!.body).toBeUndefined();
  await expect(rangesRequest(async () => new Response('no', { status: 503 }))(`${CHART_URL}?a=1`)).rejects.toThrow('fastquote.fidelity.com 503');
});

test('only held funds that are neither a stock nor an ETF are asked; due by 24 hours since the last run', () => {
  const d = ds([
    pos('position', 'AAAAX', 'Mutual Fund'), pos('position', 'AAAAX', 'Mutual Fund'), pos('position', 'BBBB', 'Equity'), pos('position', 'CCCC', 'Exchange Traded'),
    pos('position', 'DDDD', 'Others', 'REITS'), pos('core', 'MMMXX', 'Money Market'), pos('pending', 'Pending activity'), pos('position', '912828ZZ9', 'Fixed Income'), pos('position', 'EEEEX'),
  ]);
  expect(rangeSymbols(d)).toEqual(['AAAAX', 'EEEEX']);
  const now = new Date(2026, 10, 25, 10);
  expect(rangesDue(d, now)).toBe(true);
  // by the time since the last run, not the calendar day
  const ran = { ...d, rangesAt: new Date(2026, 10, 24, 11).toISOString(), rangesAsked: ['AAAAX', 'EEEEX'] };
  expect(rangesDue(ran, now)).toBe(false);
  expect(rangesDue({ ...ran, rangesAt: new Date(2026, 10, 24, 10).toISOString() }, now)).toBe(true);
  // a symbol not asked yet (a copy from before the list, a fund bought since) makes it due at once
  expect(rangesDue({ ...ran, rangesAsked: ['AAAAX'] }, now)).toBe(true);
  expect(rangesDue({ ...ran, rangesAsked: undefined }, now)).toBe(true);
  expect(rangesDue(ds([pos('position', 'BBBB', 'Equity')]), now)).toBe(false);
  expect(rangesDue(null, now)).toBe(false);
});

// a made-up price history: every fund closes at its base price plus the day of the month over the last 11 years
const bars = (base: number, years: number) => {
  const out: Array<{ lt: string; cl: string }> = [];
  for (let t = Date.UTC(2026, 10, 24) - years * 365 * 86400000; t <= Date.UTC(2026, 10, 24); t += 86400000) {
    const d = new Date(t);
    out.push({ lt: `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}-00:00:00`, cl: String(base + d.getUTCDate()) });
  }
  return out;
};
const answer = (symbols: string[], young: string[] = []) => `cb(${JSON.stringify({ Symbol: symbols.map((s) => ({ RequestedSymbol: s, BarList: { BarRecord: bars(10, young.indexOf(s) >= 0 ? 1 : 11) } })) })});`;
const asked = (url: string): string[] => decodeURIComponent(/symbols=([^&]*)/.exec(url)![1]!).split(',');

test('batches of 5 over 10 years of daily bars; each fund gets its nine windows from Fidelity', async () => {
  const symbols = ['AAAAX', 'BBBBX', 'CCCCX', 'DDDDX', 'EEEEX', 'FFFFX', 'GGGGX'];
  const urls: string[] = [];
  const request: RangesRequest = async (url) => { urls.push(url); return answer(asked(url), ['GGGGX']); };
  const run = await readRanges(ds(symbols.map((s) => pos('position', s, 'Mutual Fund'))), undefined, request, new Date(2026, 10, 25, 10));
  expect(urls.map(asked)).toEqual([symbols.slice(0, RANGES_BATCH), symbols.slice(RANGES_BATCH)]);
  urls.forEach((u) => {
    expect(u.startsWith(`${CHART_URL}?`)).toBe(true);
    expect(u).toContain('barWidth=DAILY');
    expect(u).toContain(`startDate=${encodeURIComponent('2016/11/15-00:00:00')}`);
  });
  expect(run).toMatchObject({ found: 7, asked: 7, today: 7, problems: [] });
  const a = run.ranges.AAAAX!;
  expect(a).toMatchObject({ asOf: '2026-11-24', close: 34, source: 'fidelity' });
  expect(a.low).toHaveLength(9);
  expect(a.low[8]).toBe(11);
  expect(a.high[8]).toBe(41);
  // a young fund: the long windows are empty
  expect(run.ranges.GGGGX!.low.slice(5)).toEqual([null, null, null, null]);
});

test('a failed batch keeps yesterday\'s entries and is one finding; a fund no longer held drops out', async () => {
  const old: SymbolRanges = { asOf: '2026-11-23', close: 20, since: '2015-01-02', low: [1, 2, 3, 4, 5, 6, 7, 8, 9], high: [21, 22, 23, 24, 25, 26, 27, 28, 29], source: 'fidelity' };
  const prev = { AAAAX: old, FFFFX: old, SOLDX: old };
  const symbols = ['AAAAX', 'BBBBX', 'CCCCX', 'DDDDX', 'EEEEX', 'FFFFX'];
  const request: RangesRequest = async (url) => {
    if (asked(url).indexOf('FFFFX') >= 0) throw new Error('fastquote.fidelity.com 500');
    return answer(asked(url).filter((s) => s !== 'AAAAX'));
  };
  const run = await readRanges(ds(symbols.map((s) => pos('position', s, 'Mutual Fund'))), prev, request, new Date(2026, 10, 25, 10));
  expect(run.problems).toEqual([{ id: 'ranges.chart', level: 'error', problem: 'fastquote.fidelity.com 500' }]);
  expect(run.ranges.FFFFX).toBe(old); // its batch failed
  expect(run.ranges.AAAAX).toBe(old); // the answer had no bars of it
  expect(run.ranges.BBBBX!.asOf).toBe('2026-11-24');
  expect(run.ranges.SOLDX).toBeUndefined();
  expect(run).toMatchObject({ found: 6, asked: 6, today: 4 });
  // an answer that is not JSONP (a login page) is a failure too, never an exception out of the run
  const login = await readRanges(ds([pos('position', 'AAAAX', 'Mutual Fund')]), undefined, async () => '<html>login</html>', new Date(2026, 10, 25));
  expect(login).toMatchObject({ found: 0, today: 0, problems: [{ id: 'ranges.chart' }] });
});

test('the feedless list adds held stocks and ETFs only; a symbol posted but not held is never asked', () => {
  const d = ds([pos('position', 'AAAAX', 'Mutual Fund'), pos('position', 'CCCC', 'Exchange Traded'), pos('position', 'BBBB', 'Equity'), pos('core', 'MMMXX', 'Money Market')]);
  expect(rangeSymbols(d, ['CCCC', 'ZZZZ', 'MMMXX'])).toEqual(['AAAAX', 'CCCC']);
  const now = new Date(2026, 10, 25, 10);
  const ran = { ...d, rangesAt: new Date(2026, 10, 25, 9).toISOString(), rangesAsked: ['AAAAX'] };
  expect(rangesDue(ran, now)).toBe(false);
  // the viewer posted an ETF no feed has: due at once, not in 24 hours
  expect(rangesDue(ran, now, ['CCCC'])).toBe(true);
  expect(rangesDue({ ...ran, rangesAsked: ['AAAAX', 'CCCC'] }, now, ['CCCC'])).toBe(false);
  // only stocks or ETFs held: nothing to ask, never due
  expect(rangesDue(ds([pos('position', 'CCCC', 'Exchange Traded')]), now, ['ZZZZ'])).toBe(false);
});

test('the same closes give the candles of each fund; a failed one keeps yesterday\'s candles, a sold one drops out', async () => {
  const request: RangesRequest = async (url) => answer(asked(url));
  const run = await readRanges(ds([pos('position', 'AAAAX', 'Mutual Fund'), pos('position', 'CCCC', 'Exchange Traded')]), undefined, request, new Date(2026, 10, 25, 10), ['CCCC']);
  expect(run.symbols).toEqual(['AAAAX', 'CCCC']);
  const c = run.candles.CCCC!;
  // 2026-11-24 is a Tuesday: the current week starts Monday 2026-11-23; closes are 10 + the day of the month
  expect(c).toMatchObject({ asOf: '2026-11-24', close: 34, source: 'fidelity' });
  expect(c.D).toEqual([['2026-11-22', 32, 32, 32], ['2026-11-23', 33, 33, 33], ['2026-11-24', 34, 34, 34]]);
  expect(c.W).toEqual([['2026-11-09', 19, 25, 25], ['2026-11-16', 26, 32, 32], ['2026-11-23', 33, 34, 34]]);
  expect(c.M[2]).toEqual(['2026-11-01', 11, 34, 34]);
  const old: SymbolCandles = { ...c, asOf: '2026-11-23' };
  const failed = await readRanges(ds([pos('position', 'AAAAX', 'Mutual Fund')]), undefined, async () => { throw new Error('fastquote.fidelity.com 500'); }, new Date(2026, 10, 25, 10), [], { AAAAX: old, SOLDX: old });
  expect(failed.candles).toEqual({ AAAAX: old });
});
