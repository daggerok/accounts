/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { BASE, files } from '../../shared/fixtures/compounders';
import { compoundersSourceOf, csField, csKey, isCsKey, measureOf, measureText, sourceFromJson } from '../../shared/compounders';
import type { DatasetIndex } from 'scores-core/loader';
import { COMPOUNDERS_CACHE_KEY, COMPOUNDERS_CHECK_MS, COMPOUNDERS_QUIET_MS, compoundersBases, compoundersFromJson, compoundersToJson, createCompoundersFeed, loadCompounders, needsLoad, readKind, publishedVersion, versionOf, withCompounders, type CompoundersState, type CompoundersVersion } from './compounders-feed';
import { positionColumn } from './position-columns';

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
    { id: 'demoRatio10y', name: { en: 'Demo ratio 10Y', ru: 'Демо отношение 10 лет' }, formula: { en: 'made-up ratio over 10 years', ru: 'made-up ratio over 10 years' } },
    { id: 'demoShare5y', name: { en: 'Demo share 5Y', ru: 'Демо доля 5 лет' }, formula: { en: 'made-up share over 5 years', ru: 'made-up share over 5 years' } },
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

test('no dataset (404): empty with no version; an earlier source and its version kept; the positions come back as they were', async () => {
  const none = await loadCompounders(['DEMO'], fake({}).fetcher, 5000, null, [BASE]);
  expect(none).toEqual({ loadedAt: 0, asked: [], source: null, version: null });
  const ps = [pos('DEMO')];
  expect(withCompounders(ps, none)).toBe(ps);
  expect(withCompounders(ps, null)).toBe(ps);
  const good = await loadCompounders(['DEMO'], fake(files()).fetcher, 1000, null, [BASE]);
  const kept = await loadCompounders(['DEMO', 'AAAA'], fake({}).fetcher, 2000, good, [BASE]);
  expect(kept.source).toBe(good.source);
  expect(kept.version).toBe(good.version);
  expect(kept.loadedAt).toBe(1000);
  expect(kept.asked).toEqual(['DEMO']);
  expect(compoundersSourceOf(null, ['DEMO'])).toBeNull();
});

test('the version: the time and print of the index; a part older than its index gives its time and no print', async () => {
  const answers = files();
  const index = answers[`${BASE}index.json`] as DatasetIndex;
  const s = await loadCompounders(['DEMO'], fake(answers).fetcher, 1000, null, [BASE]);
  expect(s.version).toEqual(versionOf(index));
  expect(s.version!.generatedAt).toBe('2026-01-02T03:04:05Z');
  expect(s.version!.print).toMatch(/^[0-9a-f]+$/);
  // a changed index (other row count) has another print at the same time
  expect(versionOf({ ...index, bytes: 2 }).print).not.toBe(s.version!.print);
  // Pages served the new index before its part: the part's older time, no print, so the next check reads again
  (answers[`${BASE}values.json`] as { generatedAt: string }).generatedAt = '2026-01-01T00:00:00Z';
  const older = await loadCompounders(['DEMO'], fake(answers).fetcher, 1000, null, [BASE]);
  expect(older.version).toEqual({ generatedAt: '2026-01-01T00:00:00Z', print: '' });
  expect(needsLoad(older, versionOf(index), ['DEMO'])).toBe(true);
});

test('the published version: every file of the feed is asked past the HTTP cache; nothing answering -> null', async () => {
  const answers = files();
  const inits: Array<RequestInit | undefined> = [];
  const fetcher = async (url: string, init?: RequestInit): Promise<Response> => { inits.push(init); return url in answers ? json(answers[url]) : json({}, false); };
  expect(await publishedVersion(fetcher, [BASE])).toEqual(versionOf(answers[`${BASE}index.json`] as DatasetIndex));
  await loadCompounders(['DEMO'], fetcher, 1000, null, [BASE]);
  expect(inits.length).toBeGreaterThan(2);
  expect(inits.every((i) => i?.cache === 'no-cache')).toBe(true);
  expect(await publishedVersion(fake({}).fetcher, [BASE])).toBeNull();
  // a moved index (the address of the new index) is followed
  const other = 'https://other.test/api/';
  const moved = { ...answers, [`${other}index.json`]: { schemaVersion: 1, dataset: 'compounders-scores', moved: `${BASE}index.json` } };
  expect((await publishedVersion(fake(moved).fetcher, [other]))!.generatedAt).toBe('2026-01-02T03:04:05Z');
});

test('needsLoad: the parts are read only for a newer published version, a new symbol or a copy without a version', () => {
  const v = (generatedAt: string, print: string): CompoundersVersion => ({ generatedAt, print });
  const copy = (version: CompoundersVersion | null, asked = ['DEMO']): CompoundersState => ({ loadedAt: 1, asked, source: { asOf: '2026-01-01', entries: {}, defs: [], measures: [] } as unknown as CompoundersState['source'], version });
  const now = v('2026-01-02T00:00:00Z', 'aa');
  expect(needsLoad(copy(now), v('2026-01-02T00:00:00Z', 'aa'), ['DEMO'])).toBe(false); // same version
  expect(needsLoad(copy(now), v('2026-01-03T00:00:00Z', 'bb'), ['DEMO'])).toBe(true); // newer
  expect(needsLoad(copy(now), v('2026-01-02T00:00:00Z', 'bb'), ['DEMO'])).toBe(true); // same run time, other index
  expect(needsLoad(copy(now), null, ['DEMO'])).toBe(false); // check failed: the copy stays
  expect(needsLoad(null, null, ['DEMO'])).toBe(false);
  expect(needsLoad(copy(now), v('2026-01-01T00:00:00Z', 'cc'), ['DEMO'])).toBe(false); // the copy is newer
  expect(needsLoad(copy(null), now, ['DEMO'])).toBe(true); // an old copy without a version
  expect(needsLoad(copy(now), now, ['DEMO', 'AAAA'])).toBe(true); // a new symbol
  expect(needsLoad(null, now, ['DEMO'])).toBe(true);
  expect(needsLoad({ ...copy(now), source: null }, now, ['DEMO'])).toBe(true);
});

test('a symbol is found under the spelling of the feed (BRK.B as BRK-B), and the positions get their row', async () => {
  const answers = files();
  const v = answers[`${BASE}values.json`] as { rows: unknown[][] };
  v.rows.push(['DEMO-B', 3, 4]);
  const s = await loadCompounders(['DEMO.B', 'DEMO', 'AAAA'], fake(answers).fetcher, 1000, null, [BASE]);
  expect(s.source!.entries['DEMO.B']!.demoRatio10y).toBe(3);
  const out = withCompounders([pos('DEMO'), pos('AAAA'), pos('1111')], s);
  expect(out[0]!.compounder).toEqual({ fields: s.source!.entries.DEMO!, asOf: '2026-01-01', levelIds: s.source!.defs.map((d) => d.id) });
  expect(out[2]!.compounder).toBeUndefined();
  // sort and filter read the number of the row; no number is an empty cell
  const col = positionColumn(csKey('demoShare5y'));
  expect(col.value!(out[0]!)).toBe(61);
  expect(col.value!(out[1]!)).toBeUndefined();
  expect(col.text(out[2]!)).toBe('');
  expect(positionColumn(csKey('cDemoA')).value!(out[1]!)).toBe(-2);
});

test('the cache round trip with the version, an old copy reads with no version, and a broken cache reads as nothing', async () => {
  const s = await loadCompounders(['DEMO'], fake(files()).fetcher, 1000, null, [BASE]);
  const back = compoundersFromJson(compoundersToJson(s))!;
  expect(back).toEqual(s);
  expect(back.version).toEqual(s.version);
  const old = JSON.parse(compoundersToJson(s)) as Record<string, unknown>;
  delete old.version;
  expect(compoundersFromJson(JSON.stringify(old))!.version).toBeNull();
  expect(compoundersFromJson(JSON.stringify({ ...old, version: { generatedAt: 1 } }))!.version).toBeNull();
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

/** a feed over a fake published version and a fake load that counts its calls */
function feedOf(start: CompoundersVersion | null) {
  const n = { checks: 0, loads: 0 };
  let published = start;
  let gate: Promise<void> | null = null;
  const source = (tag: string) => ({ asOf: tag, entries: {}, defs: [], measures: [] }) as unknown as CompoundersState['source'];
  const feed = createCompoundersFeed({
    published: async () => { n.checks += 1; return published; },
    load: async (symbols, _f, now) => { n.loads += 1; if (gate) await gate; return { loadedAt: now, asked: symbols.slice(), source: source(published?.generatedAt ?? '-'), version: published }; },
  });
  return { feed, n, publish: (v: CompoundersVersion | null) => { published = v; }, hold: (p: Promise<void> | null) => { gate = p; } };
}
const V1: CompoundersVersion = { generatedAt: '2026-01-02T00:00:00Z', print: 'a1' };
const V2: CompoundersVersion = { generatedAt: '2026-01-03T00:00:00Z', print: 'b2' };

test('the feed: the first ask of a page always checks, a second within 30 s does not, a later one reads only a new version', async () => {
  const { feed, n, publish } = feedOf(V1);
  const t = 10 * COMPOUNDERS_CHECK_MS;
  await feed.ensure(['DEMO'], fake({}).fetcher, t);
  expect(n).toEqual({ checks: 1, loads: 1 });
  expect(feed.store.get()!.version).toEqual(V1);
  await feed.ensure(['DEMO'], fake({}).fetcher, t + COMPOUNDERS_QUIET_MS - 1);
  expect(n).toEqual({ checks: 1, loads: 1 });
  await feed.ensure(['DEMO'], fake({}).fetcher, t + COMPOUNDERS_CHECK_MS);
  expect(n).toEqual({ checks: 2, loads: 1 }); // same version: no parts read
  publish(V2);
  await feed.ensure(['DEMO'], fake({}).fetcher, t + 2 * COMPOUNDERS_CHECK_MS);
  expect(n).toEqual({ checks: 3, loads: 2 });
  expect(feed.store.get()!.version).toEqual(V2);
  // a new symbol within 30 s is asked at once
  await feed.ensure(['DEMO', 'AAAA'], fake({}).fetcher, t + 2 * COMPOUNDERS_CHECK_MS + 1);
  expect(n).toEqual({ checks: 4, loads: 3 });
  // the first ask of a fresh page (a reload) checks even right after the copy was read
  const page2 = feedOf(V2);
  page2.feed.store.set(feed.store.get());
  await page2.feed.ensure(['DEMO', 'AAAA'], fake({}).fetcher, t + 2 * COMPOUNDERS_CHECK_MS + 2);
  expect(page2.n).toEqual({ checks: 1, loads: 0 });
});

test('the feed: ↻ reads without a check, a failed check keeps the copy, and only one read runs at a time', async () => {
  const { feed, n, publish, hold } = feedOf(V1);
  await feed.ensure(['DEMO'], fake({}).fetcher, 1000);
  const copy = feed.store.get();
  await feed.ensure(['DEMO'], fake({}).fetcher, 1001, true);
  expect(n).toEqual({ checks: 1, loads: 2 });
  // the index does not answer: the copy stays, quietly
  publish(null);
  await feed.ensure(['DEMO'], fake({}).fetcher, 1000 + COMPOUNDERS_CHECK_MS);
  expect(n).toEqual({ checks: 2, loads: 2 });
  expect(feed.store.get()!.version).toEqual(copy!.version);
  // two asks while a read runs: one read, the second waits for it; busy while it runs
  publish(V2);
  let open = (): void => undefined;
  hold(new Promise<void>((r) => { open = r; }));
  const a = feed.ensure(['DEMO'], fake({}).fetcher, 1000 + 2 * COMPOUNDERS_CHECK_MS);
  const b = feed.ensure(['DEMO'], fake({}).fetcher, 1000 + 3 * COMPOUNDERS_CHECK_MS, true);
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  expect(feed.busy.get()).toBe(true);
  open();
  await Promise.all([a, b]);
  expect(n).toEqual({ checks: 3, loads: 3 });
  expect(feed.busy.get()).toBe(false);
  expect(feed.store.get()!.version).toEqual(V2);
});

test('readKind: the same version, a newer one, nothing reached', () => {
  expect(readKind(V1, { ...V1 }, true)).toBe('same');
  expect(readKind(V1, V2, true)).toBe('newer');
  expect(readKind(null, V1, true)).toBe('newer');
  expect(readKind(V1, V1, false)).toBe('failed');
  expect(readKind(null, null, false)).toBe('failed');
});

test('the feed: a forced read leaves its result, same, newer or failed; an ordinary check leaves none; the next force clears it first', async () => {
  const { feed, publish } = feedOf(V1);
  await feed.ensure(['DEMO'], fake({}).fetcher, 1000);
  expect(feed.result.get()).toBeNull();
  await feed.ensure(['DEMO'], fake({}).fetcher, 2000, true);
  expect(feed.result.get()).toEqual({ kind: 'same', generatedAt: V1.generatedAt });
  publish(V2);
  await feed.ensure(['DEMO'], fake({}).fetcher, 3000, true);
  expect(feed.result.get()).toEqual({ kind: 'newer', generatedAt: V2.generatedAt });
  // nothing answers: load hands back the copy untouched
  const down = createCompoundersFeed({ published: async () => null, load: async (_s, _f, _n, prev) => ({ loadedAt: prev?.loadedAt ?? 0, asked: prev?.asked ?? [], source: prev?.source ?? null, version: prev?.version ?? null }) });
  down.store.set(feed.store.get());
  await down.ensure(['DEMO'], fake({}).fetcher, 4000, true);
  expect(down.result.get()).toEqual({ kind: 'failed', generatedAt: V2.generatedAt });
  // a load that throws is a failure too
  const boom = createCompoundersFeed({ published: async () => null, load: async () => { throw new Error('down'); } });
  await boom.ensure(['DEMO'], fake({}).fetcher, 5000, true);
  expect(boom.result.get()).toEqual({ kind: 'failed', generatedAt: null });
});
