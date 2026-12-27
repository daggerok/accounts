// A made-up badge file of the ETFs hub for the tests
const item = (id: string, en: string, ru: string, tip: { en: string; ru: string } | null = null) => ({ id, name: { en, ru }, tip });

export const PROFILE_FILE = {
  schemaVersion: 1,
  generatedAt: '2026-12-01T00:00:00Z',
  enums: {
    category: [item('LOW_VOLATILITY', 'Low volatility', 'Низкая волатильность'), item('CURRENCY_HEDGED', 'Currency-hedged', 'Валютный хедж')],
    benchmark: [],
    weighting: [item('EQUAL_WEIGHTED', 'Equal-weighted', 'Равные веса'), item('MARKET_CAP_WEIGHTED', 'Cap-weighted', 'По капитализации')],
    tax: [item('NO_K1_VERIFIED', '1099-Only', 'Только 1099', { en: 'Checked', ru: 'Проверено' }), item('SCHEDULE_K1', 'Schedule K-1', 'Schedule K-1')],
    role: [],
  },
  fields: ['ticker', 'category', 'tags', 'benchmark', 'benchmarkVerified', 'weighting', 'weightingVerified', 'tax', 'taxVerified', 'role', 'roleVerified'],
  rows: [
    ['DEMO', 'LOW_VOLATILITY', ['CURRENCY_HEDGED'], null, false, 'EQUAL_WEIGHTED', false, ['NO_K1_VERIFIED'], [true], null, false],
    ['1111', 'CURRENCY_HEDGED', [], null, false, 'MARKET_CAP_WEIGHTED', true, ['SCHEDULE_K1'], [true], null, false],
  ],
};
