/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import { accountBreakdown } from '../../shared/beta';
import { combine } from '../../shared/history';
import { buildDataset } from '../../shared/parse';
import { allocation, ofKind, positionsIn, totalsOf } from './derive';
import { incomeFacts, incomeMedian } from './income';
import { near52 } from './ranges-view';
import { periodBounds, upcomingDividends, windowEnd } from './dividends';
import { accountBetas, dividendsView, incomeView, sectorAllocation, summaryBase, typeName } from './summary';

const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: 't' });
const today = '2026-11-20';

test('the Summary parts give what the cards worked out inline before', () => {
  [ds.accounts, ds.accounts.slice(0, 1), ds.accounts.slice(1)].forEach((accounts) => {
    const ps = positionsIn(ds, accounts);
    const base = summaryBase(ds, accounts);
    expect(base).toEqual({
      tot: totalsOf(accounts), ps, n52: near52(ps),
      sectors: sectorAllocation(ps), types: allocation(ps, (p) => typeName(p.securityType)),
      balance: combine(ds.history, accounts.map((a) => a.number)),
    });
    (['all', 'fund', 'stock', 'none'] as const).forEach((kind) => {
      (['DTM', '1M', 'DTQ', '1Q'] as const).forEach((w) => {
        const until = windowEnd(today, w);
        expect(dividendsView(ps, kind, w, today)).toEqual({ ps: ofKind(ps, kind), until, divs: upcomingDividends(ofKind(ps, kind), today, until) });
      });
      const b = periodBounds(today);
      const store = { version: 1 as const, at: 'x', synced: Object.fromEntries(accounts.map((a) => [a.number, today])), rows: [] };
      [null, store].forEach((txns) => {
        const facts = (x: [string, string]) => incomeFacts(txns, accounts, ps, kind, x[0], x[1], today);
        expect(incomeView(txns, accounts, ps, kind, today)).toEqual({ Y: facts(b.year), Q: facts(b.quarter), M: facts(b.month), medians: { M: incomeMedian(txns, accounts, ps, kind, today, 'M'), Q: incomeMedian(txns, accounts, ps, kind, today, 'Q'), Y: incomeMedian(txns, accounts, ps, kind, today, 'Y') } });
      });
    });
    const betas = accountBetas(ps, accounts, ds.betas);
    accounts.forEach((a) => expect(betas.get(a.number)).toEqual(accountBreakdown(ps, a.number, ds.betas)));
  });
});

test('the dividends window: the payouts until the end of the month by default, the quarter ahead on 1Q', () => {
  const ps = positionsIn(ds, ds.accounts);
  expect(dividendsView(ps, 'all', 'DTM', today).until).toBe('2026-11-30');
  expect(dividendsView(ps, 'all', '1Q', today).until).toBe('2027-02-20');
});

test('the allocation cards name Exchange Traded as ETF, other types as Fidelity does', () => {
  expect(['Exchange Traded', 'Equity', 'Mutual Fund', undefined].map(typeName)).toEqual(['ETF', 'Equity', 'Mutual Fund', undefined]);
});

test('sector allocation: the sectors, largest first, then one Other for funds, cash and the rest', () => {
  const pos = (symbol: string, currentValue: number, o: Partial<import('../../shared/model').Position>) => ({ account: 'A', kind: 'position' as const, symbol, description: '', currentValue, fields: {}, ...o });
  const ps = [pos('VOO', 500, { securityType: 'Exchange Traded' }), pos('KO', 100, { securityType: 'Equity', sector: 'Consumer staples' }), pos('MSFT', 300, { securityType: 'Equity', sector: 'Information technology' }), pos('FXAIX', 50, { securityType: 'Mutual Fund' }), { ...pos('SPAXX', 50, {}), kind: 'core' as const }];
  const s = sectorAllocation(ps);
  expect(s.map((x) => [x.name, x.pct, !!x.outside])).toEqual([['Information technology', 30, false], ['Consumer staples', 10, false], ['Other', 60, true]]);
  expect(sectorAllocation(ps.slice(1, 3)).some((x) => x.outside)).toBe(false); // only sectors: no Other
});
