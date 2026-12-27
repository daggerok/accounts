/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { CHART_URL } from '../shared/chart';
import { closesPlan, packCloses, trackedSymbols, type ClosesStore, type Tracked } from '../shared/closes';
import { addDays } from '../shared/dates';
import { closesDue, closesRequest, readCloses } from './closes-sync';
import { RANGES_BATCH, rangesRequest, type RangesRequest } from './ranges-sync';

// made-up tickers and prices only (public repo)
const NOW = new Date(Date.UTC(2026, 11, 14, 17)); // Monday 2026-12-14, noon in New York
const LAST = '2026-12-11'; // the last bar the made-up answers have: Friday
const tracked = (symbol: string, from: string, until = '2026-12-14'): Tracked => ({ symbol, from, until });

// every weekday from `start` to LAST closes at the symbol's base plus the day of the month in cents; `scale` divides it
const bars = (start: string, base: number, scale = 1) => {
  const out: Array<{ lt: string; cl: string }> = [];
  for (let d = start; d <= LAST; d = addDays(d, 1)) {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    out.push({ lt: `${d.replace(/-/g, '/')}-00:00:00`, cl: String((base + Number(d.slice(8)) / 100) / scale) });
  }
  return out;
};
const asked = (url: string): string[] => decodeURIComponent(/symbols=([^&]*)/.exec(url)![1]!).split(',');
const startOf = (url: string): string => decodeURIComponent(/startDate=([^&]*)/.exec(url)![1]!).slice(0, 10).replace(/\//g, '-');
const BASE: Record<string, number> = { DEMA: 10, DEMB: 20, DEMC: 30, DEMD: 40, DEME: 50, DEMF: 60, DEMO: 70 };
// the price history answer of the asked symbols from the asked start; `none`: symbols Fidelity has no bars for
const answer = (url: string, none: string[] = [], scale = 1): string =>
  `cb(${JSON.stringify({ Symbol: asked(url).map((s) => ({ RequestedSymbol: s, BarList: { BarRecord: none.indexOf(s) >= 0 ? [] : bars(startOf(url), BASE[s] ?? 1, scale) } })) })});`;

test('closes go out by the price history GET of the ranges and nothing else', async () => {
  expect(closesRequest).toBe(rangesRequest);
  let sent = 0;
  const req = closesRequest(async () => { sent++; return new Response('cb({})'); });
  await expect(req('https://digital.fidelity.com/ftgw/digital/trade/api/order')).rejects.toThrow('not allowed');
  expect(sent).toBe(0);
});

test('a full read: batches of 5 from the earliest first day of the batch; each symbol packed', async () => {
  const list = ['DEMA', 'DEMB', 'DEMC', 'DEMD', 'DEME', 'DEMF', 'DEMO'].map((s, i) => tracked(s, addDays('2026-03-02', i)));
  const urls: string[] = [];
  const request: RangesRequest = async (url) => { urls.push(url); return answer(url); };
  const run = await readCloses(null, list, request, NOW);
  expect(urls.map(asked)).toEqual([list.slice(0, RANGES_BATCH).map((t) => t.symbol), list.slice(RANGES_BATCH).map((t) => t.symbol)]);
  urls.forEach((u) => { expect(u.startsWith(`${CHART_URL}?`)).toBe(true); expect(u).toContain('barWidth=DAILY'); });
  expect(urls.map(startOf)).toEqual(['2026-03-02', '2026-03-07']);
  expect(run).toMatchObject({ found: 7, asked: 7, today: 7, problems: [] });
  const demo = run.store.symbols.DEMO!;
  expect(demo.from).toBe('2026-03-09'); // the first weekday on or after 2026-03-07
  expect(demo.asOf).toBe(LAST);
  expect(demo.closes[0]).toBe(70.09);
  expect(run.store.at).toBe(NOW.toISOString());
  // everything is stored to the last workday: nothing is due, a second run the same day sends no request
  expect(closesPlan(run.store, list, '2026-12-14')).toEqual({ full: [], topUp: [] });
  expect(closesDue(run.store, list, NOW)).toBe(false);
  expect(closesDue({ ...run.store, at: '2026-12-01T00:00:00.000Z' }, list, NOW)).toBe(false);
});

test('a top-up asks from 10 days before the oldest stored close and adds the new bars', async () => {
  const stored = packCloses(bars('2026-03-02', 70).map((b) => ({ date: b.lt.slice(0, 10).replace(/\//g, '-'), close: Number(b.cl) })).filter((b) => b.date <= '2026-12-08'))!;
  const store: ClosesStore = { version: 1, at: '2026-12-13T15:00:00.000Z', symbols: { DEMO: stored }, asked: {} };
  const list = [tracked('DEMO', '2026-02-20')];
  expect(closesPlan(store, list, '2026-12-14').topUp).toEqual(list);
  const urls: string[] = [];
  const run = await readCloses(store, list, async (url) => { urls.push(url); return answer(url); }, NOW);
  expect(urls.map(startOf)).toEqual(['2026-11-28']);
  expect(run.store.symbols.DEMO!.from).toBe(stored.from);
  expect(run.store.symbols.DEMO!.asOf).toBe(LAST);
  expect(run.store.symbols.DEMO!.closes.length).toBe(stored.closes.length + 3);
  expect(run).toMatchObject({ found: 1, asked: 1, today: 1, problems: [] });
});

test('a top-up whose overlap changed (a split) reads the symbol again in full in the same run', async () => {
  // stored before a 2-for-1 split: every close twice what Fidelity gives now
  const stored = packCloses(bars('2026-03-02', 70).map((b) => ({ date: b.lt.slice(0, 10).replace(/\//g, '-'), close: Number(b.cl) * 2 })).filter((b) => b.date <= '2026-12-08'))!;
  const store: ClosesStore = { version: 1, at: '2026-12-13T15:00:00.000Z', symbols: { DEMO: stored }, asked: {} };
  const urls: string[] = [];
  const run = await readCloses(store, [tracked('DEMO', '2026-02-20')], async (url) => { urls.push(url); return answer(url); }, NOW);
  expect(urls.map(startOf)).toEqual(['2026-11-28', '2026-02-20']);
  const demo = run.store.symbols.DEMO!;
  expect(demo.from).toBe('2026-02-20'); // read in full from the first day again
  expect(demo.closes[demo.days.indexOf(10)]).toBe(70.02); // 2026-03-02: the adjusted close, not the stored 140.04
  expect(demo.asOf).toBe(LAST);
});

test('a failed batch keeps what is stored and is one finding; a symbol with no bars is asked again in 7 days', async () => {
  const old = packCloses([{ date: '2026-03-02', close: 5 }, { date: '2026-12-01', close: 6 }])!;
  const store: ClosesStore = { version: 1, at: '2026-12-13T15:00:00.000Z', symbols: { DEMF: old }, asked: {} };
  const list = ['DEMA', 'DEMB', 'DEMC', 'DEMD', 'DEME'].map((s) => tracked(s, '2026-03-02')).concat([tracked('DEMF', '2026-03-02'), tracked('DEMO', '2026-03-02')]);
  const request: RangesRequest = async (url) => {
    if (asked(url).indexOf('DEMF') >= 0 || asked(url).indexOf('DEMO') >= 0) throw new Error('fastquote.fidelity.com 500');
    return answer(url, ['DEMB']);
  };
  const run = await readCloses(store, list, request, NOW);
  expect(run.problems).toEqual([{ id: 'closes.chart', level: 'error', problem: 'fastquote.fidelity.com 500' }]);
  expect(run.store.symbols.DEMF).toBe(old);
  expect(run.store.symbols.DEMB).toBeUndefined();
  expect(run.store.asked).toEqual({ DEMB: '2026-12-14' });
  expect(run).toMatchObject({ found: 5, asked: 7, today: 4 });
  // DEMO's batch failed too: it is neither stored nor asked, so the run is due again (at most once an hour, portfolio.ts)
  expect(closesDue(run.store, list, NOW)).toBe(true);
  const plan = closesPlan(run.store, list, '2026-12-14');
  expect(plan.full.map((t) => t.symbol)).toEqual(['DEMO']);
  expect(plan.topUp.map((t) => t.symbol)).toEqual(['DEMF']);
  // DEMB is left alone for 7 days, then asked again
  expect(closesPlan(run.store, list, '2026-12-21').full.map((t) => t.symbol)).toContain('DEMB');
  // an answer that is not JSONP (a login page) is a failure too, never an exception out of the run
  const login = await readCloses(null, [tracked('DEMO', '2026-03-02')], async () => '<html>login</html>', NOW);
  expect(login).toMatchObject({ found: 0, today: 0, problems: [{ id: 'closes.chart' }] });
});

test('due: nothing stored, a day since the last run with something behind, or a ticker bought since', () => {
  const list = [tracked('DEMO', '2026-03-02')];
  expect(closesDue(null, list, NOW)).toBe(true);
  expect(closesDue(null, [], NOW)).toBe(false);
  const behind: ClosesStore = { version: 1, at: '2026-12-14T10:00:00.000Z', symbols: { DEMO: packCloses([{ date: '2026-03-02', close: 1 }, { date: '2026-12-09', close: 2 }])! }, asked: {} };
  expect(closesDue(behind, list, NOW)).toBe(false); // behind, but the last run was 7 hours ago
  expect(closesDue({ ...behind, at: '2026-12-13T16:00:00.000Z' }, list, NOW)).toBe(true);
  expect(closesDue(behind, list.concat([tracked('DEMB', '2026-12-04')]), NOW)).toBe(true);
  expect(closesDue({ ...behind, asked: { DEMB: '2026-12-13' } }, list.concat([tracked('DEMB', '2026-12-04')]), NOW)).toBe(false);
});

test('held symbols bought recently: one full read of ceil(N/5) requests, then top-ups only, also for one listed recently', async () => {
  const held = ['DEMA', 'DEMB', 'DEMC', 'DEMD', 'DEME', 'DEMF', 'DEMO']; // DEMO was listed in November
  const listed: Record<string, string> = { DEMO: '2026-11-02' };
  const positions = held.map((symbol) => ({ account: 'X1111', kind: 'position' as const, symbol, description: '', fields: {} }));
  const rows = held.map((symbol) => ({ account: 'X1111', date: '2026-12-01', mnemonic: 'BOT', cat: 'TR', sub: 'BY', dir: '', symbol, qty: 1, net: -10, desc: '', cancelled: false }));
  const series = (from: string, to: string) => {
    const out: Array<{ date: string; close: number }> = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) out.push({ date: d, close: 10 });
    return out;
  };
  // what the script before this change stored: every symbol from 10 days before its first row
  const old = packCloses(series('2026-11-23', '2026-12-11'))!;
  let store: ClosesStore = { version: 1, at: '2026-12-11T17:00:00.000Z', symbols: Object.fromEntries(held.concat('SPY').map((s) => [s, old])), asked: {} };
  const perDay: Array<{ full: number; all: number }> = [];
  // four weeks of runs, one each workday at noon in New York
  for (let day = '2026-12-14'; day <= '2027-01-08'; day = addDays(day, 1)) {
    if ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) continue;
    const count = { full: 0, all: 0 };
    const request: RangesRequest = async (url) => {
      count.all++;
      if (startOf(url) < addDays(day, -100)) count.full++;
      return `cb(${JSON.stringify({ Symbol: asked(url).map((s) => {
        const start = listed[s] && listed[s]! > startOf(url) ? listed[s]! : startOf(url);
        return { RequestedSymbol: s, BarList: { BarRecord: series(start, addDays(day, -1)).map((b) => ({ lt: `${b.date.replace(/-/g, '/')}-00:00:00`, cl: String(b.close) })) } };
      }) })})`;
    };
    store = (await readCloses(store, trackedSymbols(rows, positions, day), request, new Date(`${day}T17:00:00Z`))).store;
    perDay.push(count);
  }
  // day 1 (a Monday, everything stored to Friday, so nothing to top up): only the 7 held in full, ceil(7/5) = 2 requests;
  // every later day the 8 top-ups in 2 requests and no full read
  expect(perDay[0]).toEqual({ full: 2, all: 2 });
  expect(perDay.slice(1)).toEqual(perDay.slice(1).map(() => ({ full: 0, all: 2 })));
  expect(perDay.length).toBe(20);
  expect(store.symbols.DEMA!.closes.length).toBeGreaterThanOrEqual(200);
  expect(store.symbols.DEMO!.from).toBe('2026-02-17'); // the day asked from, its first bar stays the listing day
  expect(addDays(store.symbols.DEMO!.from, store.symbols.DEMO!.days[0]!)).toBe('2026-11-02');
});
