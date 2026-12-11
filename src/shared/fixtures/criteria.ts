/// <reference lib="esnext" />
// A criteria file as the Stocks app publishes it, two made-up rows (Demo, 1111): never real holdings (public repo)
export const FILE = {
  schemaVersion: 1, criteriaVersion: 1, generatedAt: '2026-12-11T01:41:12Z', asOf: { feed: '2026-12-11T01:41:11Z', price: '2026-12-09' },
  defs: [
    { icon: '💰', id: 'cPe', group: 'valuation', reads: ['pe'], range: [-3, 3], name: { en: 'P/E', ru: 'P/E' }, tip: { en: 'Price per dollar of yearly profit', ru: 'Цена доллара прибыли' }, levels: 'low: 10, 15, 20, 25, 35, 50 (+3..-2), else -3', substitute: false },
    { icon: '🛡️', id: 'cDivCover', group: 'dividends', reads: ['fcfPayout'], range: [-3, 3], name: { en: 'Dividend cover', ru: 'Покрытие дивиденда' }, tip: { en: 'tip', ru: 'подсказка' }, levels: '', substitute: false },
  ],
  stops: [{ id: 'stopDemo', icon: '🪤', title: { en: 'Demo stop', ru: 'Демо-стоп' } }],
  presets: [],
  fields: ['ticker', 'businessType', 'dividendYield', 'pe', 'fcfPayout', 'cPe', 'cDivCover', 'valuationSum', 'valuationJudged', 'redFlagCount', 'redFlags', 'tags', 'stops', 'rank'],
  rows: [
    ['Demo', 'regular', 2.1, 39.2, 40, -2, 1, -2, 1, 1, ['cPe'], [], ['stopDemo'], -1],
    ['1111', 'bank', 0, null, null, null, null, null, 0, 0, [], [], [], null],
  ],
};

/** three criteria and three made-up rows: Demo green in all three, Half red in one, 1111 N/A in all (a bank) */
export const THREE = {
  schemaVersion: 1, criteriaVersion: 1, generatedAt: '2026-12-11T01:41:12Z', asOf: { feed: '2026-12-11T01:41:11Z', price: '2026-12-09' },
  defs: ['cDivCover', 'cStreak', 'cChowder'].map((id, i) => ({ icon: ['🛡️', '🏆', '🍲'][i]!, id, group: 'dividends', reads: [`raw${i}`], range: [-3, 3] as [number, number], name: { en: `Name ${id}`, ru: `Имя ${id}` }, tip: { en: `Tip ${id}`, ru: `Подсказка ${id}` }, levels: '', substitute: false })),
  stops: [],
  presets: [],
  fields: ['ticker', 'businessType', 'dividendYield', 'raw0', 'raw1', 'raw2', 'cDivCover', 'cStreak', 'cChowder', 'dividendsSum', 'dividendsJudged', 'redFlagCount', 'redFlags', 'tags', 'stops', 'rank'],
  rows: [
    ['Demo', 'regular', 2, 1, 1, 1, 2, 1, 1, 4, 3, 0, [], [], [], 4],
    ['Half', 'regular', 2, 1, 1, 1, 1, -2, 2, 1, 3, 1, ['cStreak'], [], [], 1],
    ['1111', 'bank', 2, null, null, null, null, null, null, null, 0, 0, [], [], [], null],
  ],
};
