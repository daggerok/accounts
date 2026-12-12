/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { BASE, files } from '../../shared/fixtures/compounders';
import { compoundersSourceOf, csField, csKey, isCsKey, measureOf, measureText, sourceFromJson } from '../../shared/compounders';
import { COMPOUNDERS_CACHE_KEY, compoundersBases, compoundersFromJson, compoundersToJson, createCompoundersFeed, loadCompounders, withCompounders } from './compounders-feed';
import { positionColumn } from './position-columns';
import { FEED_GAP_MS, FEED_RETRY_MS } from './feeds';

const json = (body: unknown, ok = true): Response => ({ ok, json: async () => body }) as unknown as Response;
/** a fake fetch over `answers` that lists every address asked */
function fake(answers: Record<string, unknown>) {
  const asked: string[] = [];
  const fetcher = async (url: string): Promise<Response> => { asked.push(url); return url in answers ? json(answers[url]) : json({}, false); };
  return { fetcher, asked };
}
const pos = (symbol: string): Position => ({ account: 'T0000001', kind: 'position', symbol, description: symbol, quantity: 1, lastPrice: 1, currentValue: 1, fields: {} }) as Position;

test('the bases: the clone next to the page first, then Pages; the key is the data repo name', () => {
  expect(compoundersBases()).toEqual(['../compounders-scores/api/', 'https://daggerok.github.io/compounders-scores/api/']);
  expect(COMPOUNDERS_CACHE_KEY).toBe('compounders-scores');
  expect(csKey('cDemoA')).toBe('cs:cDemoA');
  expect(isCsKey('cs:cDemoA') && !isCsKey('buy:cDemoA')).toBe(true);
  expect(csField('cs:demoRatio10y')).toBe('demoRatio10y');
});

test('both parts: the rows of the held symbols only, the levels from meta.defs, the values named by meta.fields', async () => {
  const { fetcher } = fake(files());
  const s = await loadCompounders(['DEMO', 'AAAA', '1111'], fetcher, 1000, null, [BASE]);
  expect(s.loadedAt).toBe(1000);
  const src = s.source!;
  expect(Object.keys(src.entries).sort()).toEqual(['AAAA', 'DEMO']);
  expect(src.defs.map((d) => d.id)).toEqual(['cDemoA', 'cDemoB']);
  expect(src.measures).toEqual([
    { id: 'demoRatio10y', name: { en: 'Demo ratio 10Y', ru: 'Демо отношение 10 лет' }, formula: 'made-up ratio over 10 years' },
    { id: 'demoShare5y', name: { en: 'Demo share 5Y', ru: 'Демо доля 5 лет' }, formula: 'made-up share over 5 years' },
  ]);
  expect(src.entries.DEMO).toEqual({ ticker: 'DEMO', cDemoA: 2, cDemoB: 0, demoRatio10y: 0.5, demoShare5y: 61 });
  expect(src.asOf).toBe('2026-01-01');
});

test('a published index without the part levels yet: the values alone, no level column, nothing breaks', async () => {
  const { fetcher, asked } = fake(files(false));
  const s = await loadCompounders(['DEMO'], fetcher, 1000, null, [BASE]);
  expect(s.source!.defs).toEqual([]);
  expect(s.source!.measures.map((m) => m.id)).toEqual(['demoRatio10y', 'demoShare5y']);
  expect(s.source!.entries.DEMO).toEqual({ ticker: 'DEMO', demoRatio10y: 0.5, demoShare5y: 61 });
  expect(asked.filter((u) => u.endsWith('index.json')).length).toBe(2);
});

test('the clone next to the page with values only wins over a published site with both parts', async () => {
  const other = 'https://other.test/compounders-scores/api/';
  const published = Object.fromEntries(Object.entries(files()).map(([u, v]) => [u.replace(BASE, other), v]));
  const s = await loadCompounders(['DEMO'], fake({ ...files(false), ...published }).fetcher, 1000, null, [BASE, other]);
  expect(s.source!.defs).toEqual([]);
  expect(s.source!.entries.DEMO!.demoShare5y).toBe(61);
  // the clone missing: the published site with both parts
  const p = await loadCompounders(['DEMO'], fake(published).fetcher, 1000, null, [BASE, other]);
  expect(p.source!.defs.map((d) => d.id)).toEqual(['cDemoA', 'cDemoB']);
});

test('no dataset (404): empty, tried again in 10 minutes, an earlier source kept; the positions come back as they were', async () => {
  const none = await loadCompounders(['DEMO'], fake({}).fetcher, 5 * FEED_GAP_MS, null, [BASE]);
  expect(none.source).toBeNull();
  expect(none.loadedAt).toBe(5 * FEED_GAP_MS - FEED_GAP_MS + FEED_RETRY_MS);
  const ps = [pos('DEMO')];
  expect(withCompounders(ps, none)).toBe(ps);
  expect(withCompounders(ps, null)).toBe(ps);
  const good = await loadCompounders(['DEMO'], fake(files()).fetcher, 1000, null, [BASE]);
  const kept = await loadCompounders(['DEMO'], fake({}).fetcher, 2000, good, [BASE]);
  expect(kept.source).toBe(good.source);
  expect(compoundersSourceOf(null, ['DEMO'])).toBeNull();
});

test('a symbol is found under the spelling of the feed (BRK.B as BRK-B), and the positions get their row', async () => {
  const answers = files();
  const v = answers[`${BASE}values.json`] as { rows: unknown[][] };
  v.rows.push(['DEMO-B', 3, 4]);
  const s = await loadCompounders(['DEMO.B', 'DEMO', 'AAAA'], fake(answers).fetcher, 1000, null, [BASE]);
  expect(s.source!.entries['DEMO.B']!.demoRatio10y).toBe(3);
  const out = withCompounders([pos('DEMO'), pos('AAAA'), pos('1111')], s);
  expect(out[0]!.compounder).toEqual({ fields: s.source!.entries.DEMO!, asOf: '2026-01-01' });
  expect(out[2]!.compounder).toBeUndefined();
  // sort and filter read the number of the row; no number is an empty cell
  const col = positionColumn(csKey('demoShare5y'));
  expect(col.value!(out[0]!)).toBe(61);
  expect(col.value!(out[1]!)).toBeUndefined();
  expect(col.text(out[2]!)).toBe('');
  expect(positionColumn(csKey('cDemoA')).value!(out[1]!)).toBe(-2);
});

test('the cache round trip, and a broken cache reads as nothing', async () => {
  const s = await loadCompounders(['DEMO'], fake(files()).fetcher, 1000, null, [BASE]);
  const back = compoundersFromJson(compoundersToJson(s))!;
  expect(back).toEqual(s);
  expect(compoundersFromJson('{')).toBeNull();
  expect(compoundersFromJson(JSON.stringify({ v: 2 }))).toBeNull();
  expect(sourceFromJson({ generatedAt: 1 })).toBeNull();
});

test('a value as the cell shows it: two decimals at most, nothing for no number', () => {
  expect(measureText(12.3456)).toBe('12.35');
  expect(measureText(61)).toBe('61');
  expect(measureText(null)).toBe('');
  expect(measureOf({ a: Number.NaN }, 'a')).toBeUndefined();
});

test('the feed loads once when due, not again within 6 hours for the same symbols', async () => {
  let loads = 0;
  const feed = createCompoundersFeed(async (symbols, _f, now) => { loads += 1; return { loadedAt: now, asked: symbols.slice(), source: null }; });
  await feed.ensure(['DEMO'], fake({}).fetcher, 1000);
  await feed.ensure(['DEMO'], fake({}).fetcher, 1000 + FEED_RETRY_MS);
  expect(loads).toBe(1);
  await feed.ensure(['DEMO'], fake({}).fetcher, 1000 + FEED_GAP_MS);
  expect(loads).toBe(2);
});
