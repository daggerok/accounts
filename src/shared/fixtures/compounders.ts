/// <reference lib="esnext" />
// A made-up compounders-scores dataset (pattern data-repo) for the tests: tickers DEMO and AAAA, made-up field ids and numbers.
// `files` maps the address of each file under BASE to its JSON; `withLevels: false` is the published index of before the
// first run that writes the part `levels`

export const BASE = 'https://pages.test/compounders-scores/api/';

const VALUES = { fields: ['ticker', 'demoRatio10y', 'demoShare5y'], rows: [['AAAA', 12.3456, null], ['DEMO', 0.5, 61], ['ZZZZ', 1, 2]] };
const LEVELS = { fields: ['ticker', 'cDemoA', 'cDemoB'], rows: [['AAAA', -2, null], ['DEMO', 2, 0], ['ZZZZ', 1, 1]] };
const META = {
  fields: [
    { id: 'ticker', in: 'values', name: { en: 'Ticker', ru: 'Тикер' }, formula: 'ticker as in the feed' },
    { id: 'demoRatio10y', in: 'values', name: { en: 'Demo ratio 10Y', ru: 'Демо отношение 10 лет' }, formula: 'made-up ratio over 10 years' },
    { id: 'demoShare5y', in: 'values', name: { en: 'Demo share 5Y', ru: 'Демо доля 5 лет' }, formula: 'made-up share over 5 years' },
    { id: 'cDemoA', in: 'levels', name: { en: 'Demo A', ru: 'Демо А' }, formula: 'integer level' },
  ],
  defs: [
    { icon: '🅰', id: 'cDemoA', group: 'quality', reads: ['demoRatio10y'], range: [-3, 3], name: { en: 'Demo A', ru: 'Демо А' }, tip: { en: 'Made-up criterion A', ru: 'Выдуманный критерий А' }, levels: 'low: 1, 5 (+2..+1), else -2', substitute: false },
    { icon: '🅱', id: 'cDemoB', group: 'quality', reads: ['demoShare5y'], range: [-3, 3], name: { en: 'Demo B', ru: 'Демо Б' }, tip: { en: 'Made-up criterion B', ru: 'Выдуманный критерий Б' }, levels: '', substitute: false },
  ],
};

const part = (name: string, t: { fields: string[]; rows: unknown[][] }) => ({ schemaVersion: 1, dataset: 'compounders-scores', part: name, shard: 0, of: 1, generatedAt: '2026-01-02T03:04:05Z', fields: t.fields, rows: t.rows });
const entry = (name: string, t: { fields: string[]; rows: unknown[][] }) => ({ name, fields: t.fields, rows: t.rows.length, shards: 1, files: [`${name}.json`], bytes: 1 });

/** the files of the dataset by address */
export function files(withLevels = true): Record<string, unknown> {
  const parts = [entry('values', VALUES)].concat(withLevels ? [entry('levels', LEVELS)] : []);
  const index = { schemaVersion: 1, dataset: 'compounders-scores', generatedAt: '2026-01-02T03:04:05Z', asOf: { stocks: '2026-01-02T03:04:05Z', price: '2026-01-01' }, key: 'ticker', counts: { rows: 3 }, bytes: 1, budget: 2, parts, meta: withLevels ? META : { fields: META.fields } };
  const out: Record<string, unknown> = { [`${BASE}index.json`]: index, [`${BASE}values.json`]: part('values', VALUES) };
  if (withLevels) out[`${BASE}levels.json`] = part('levels', LEVELS);
  return out;
}
