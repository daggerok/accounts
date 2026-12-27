/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The combine math of a Summary over several sources; every number is made up
import { expect, test } from 'bun:test';
import { PNL_KINDS, combinedTotals, cut, incomeReceived, pnlByKind, slicesOf, taxTreatment } from './combine';

test('combined totals: dollars summed, Total return % = Σ return ÷ Σ put in, Today over the balance before it', () => {
  const fid = { balance: 52000.1, invested: 40000, dividends: 1200.05, today: 84.12 };
  const k401 = { balance: 10000, invested: 9000, dividends: 300, today: null };
  const c = combinedTotals([fid, k401]);
  expect([c.balance, c.invested, c.dividends, c.total, c.growth, c.today]).toEqual([62000.1, 49000, 1500.05, 13000.1, 11500.05, 84.12]);
  expect(c.totalPct).toBeCloseTo((13000.1 / 49000) * 100);
  // not the average of the two percents
  expect(c.totalPct).not.toBeCloseTo((((52000.1 - 40000) / 40000) * 100 + ((10000 - 9000) / 9000) * 100) / 2);
  // the 401k adds $0 to Today, its balance is in the base of the percent
  expect(c.todayPct).toBeCloseTo((84.12 / (62000.1 - 84.12)) * 100);
  expect(combinedTotals([])).toEqual({ balance: 0, invested: 0, dividends: 0, total: 0, totalPct: null, growth: 0, today: 0, todayPct: null });
});

test('profit and loss by kind: rows and columns add up to the total return; a kind a source does not have is "--" and $0', () => {
  const t = pnlByKind([
    { id: 'investment', invested: 1000, kinds: { interest: 10, ordinary: 20, qualified: 30, shortTerm: -5, longTerm: 40, unrealized: 100.1 } },
    { id: 'retirement', invested: 500, kinds: { interest: 1, ordinary: 2, qualified: 3, shortTerm: 0, longTerm: 4, unrealized: 50.2 } },
    { id: 'k401', invested: 2000, kinds: { earnings: 70, unrealized: 130.3 } },
  ]);
  expect(t.rows.map((r) => r.kind)).toEqual(PNL_KINDS.slice());
  expect(t.rows.find((r) => r.kind === 'earnings')!.cells).toEqual([null, null, 70]);
  expect(t.rows.find((r) => r.kind === 'qualified')!.cells).toEqual([30, 3, null]);
  expect(t.rows.find((r) => r.kind === 'unrealized')!.total).toBe(280.6);
  expect(t.columns.map((c) => c.total)).toEqual([195.1, 60.2, 200.3]);
  expect(t.total).toBe(455.6);
  expect(t.total).toBe(t.rows.reduce((s, r) => Math.round((s + r.total) * 100) / 100, 0));
  expect(t.invested).toBe(3500);
  expect(t.columns[2]!.pct).toBeCloseTo(10.015);
  expect(t.pct).toBeCloseTo((455.6 / 3500) * 100);
});

test('income received by how it is taxed: qualified + ordinary and interest = taxable; taxable + tax-free + deferred + 401k = the total', () => {
  const r = incomeReceived([
    { shelter: null, interest: 1.1, ordinary: 2.2, qualified: 3.3 },
    { shelter: null, interest: 0, ordinary: 0.1, qualified: 0.2 },
    { shelter: 'free', interest: 0.5, ordinary: 1, qualified: 2 },
    { shelter: 'deferred', interest: 0, ordinary: 0, qualified: 4 },
  ], 7.77);
  expect(r).toEqual({ total: 22.17, taxable: 6.9, qualified: 3.5, ordinary: 3.4, unmarked: 0, taxFree: 3.5, deferred: 4, k401: 7.77 });
  // a taxable dividend not marked yet is taxable, in neither qualified nor ordinary
  expect(incomeReceived([{ shelter: null, interest: 0, ordinary: 1, qualified: 2, unmarked: 0.25 }], 0)).toMatchObject({ total: 3.25, taxable: 3.25, unmarked: 0.25 });
  expect(incomeReceived([])).toEqual({ total: 0, taxable: 0, qualified: 0, ordinary: 0, unmarked: 0, taxFree: 0, deferred: 0, k401: 0 });
});

test('slices: dollars of a name summed over the sources, percents from the summed dollars, the largest first', () => {
  const s = slicesOf([['ETFs', 100.1], ['Stocks', 50], ['ETFs', 49.9, 'with the 401k fund'], ['Cash', 0], ['Mutual funds', 50]]);
  expect(s.map((x) => [x.name, x.value])).toEqual([['ETFs', 150], ['Stocks', 50], ['Mutual funds', 50]]);
  expect(s[0]!.note).toBe('with the 401k fund');
  expect(s.map((x) => x.pct)).toEqual([60, 20, 20]);
  expect(slicesOf([])).toEqual([]);
});

test('an amount cut by shares adds up to the cent, the last part takes the rounding', () => {
  const parts = cut(100, { a: 1, b: 1, c: 1 });
  expect(parts).toEqual([['a', 33.33], ['b', 33.33], ['c', 33.34]]);
  expect(Math.round(parts.reduce((s, [, v]) => s + v * 100, 0))).toBe(10000);
  expect(cut(10, { roth: 0, pretax: 0 })).toEqual([['roth', 0], ['pretax', 10]]);
  expect(cut(5, {})).toEqual([]);
});

test('tax treatment: taxable, tax-free later (Roth IRAs + the 401k\'s Roth part), taxed when taken out (the rest of the retirement money)', () => {
  const s = taxTreatment({ taxable: 1000, roth: 300, deferred: 200, k401: { balance: 1000, invested: { roth: 250, pretax: 500, employer: 250 } } });
  expect(s.map((x) => [x.name, x.value])).toEqual([['Tax-deferred', 950], ['Taxable', 1000], ['Tax-free', 550]].sort((a, b) => (b[1] as number) - (a[1] as number)));
  expect(s.reduce((x, y) => x + y.value, 0)).toBe(2500);
  expect(s.reduce((x, y) => x + y.pct, 0)).toBeCloseTo(100);
  expect(taxTreatment({ taxable: 10, roth: 0, deferred: 0 }).map((x) => x.name)).toEqual(['Taxable']);
});
