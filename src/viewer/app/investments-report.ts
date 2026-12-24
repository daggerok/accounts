/// <reference lib="esnext" />
// Fidelity Reports, Investments (owner 2026-12-01: the last report of fidelity-reports to port): the report of
// fidelity-reports (`investmentsReport`, scio-examples' BuildFidelityAccountsInvestmentsScioApp), from the positions the
// viewer has. Per account: for each position, how much more to put in so its cost basis reaches $2, $3 ... $40, $45 ...
// $100, in dollars and in shares at the last price (rounded up to 0.001); the steps shown are the ones some position
// still needs at least a $1 order for, up to the first one no position has reached; the positions by the last shown
// step, the smallest first, then the largest market cap. A position Fidelity gives no cost basis for has no steps: its
// cost and what it needs are unknown (null, "--" in the table, empty in the CSV), never $0, and it comes last
import type { Account, Position } from '../../shared/model';
import { activeMultiples, capOf } from './dividends-report';

const INVESTMENT_STEPS = Array.from({ length: 39 }, (_, i) => i + 2).concat([45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]);
/** Fidelity takes no order under $1 */
const MIN_ORDER = 1;

export interface InvestmentLine {
  symbol: string;
  value: number; // current value $
  cost: number | null; // cost basis total $; null: Fidelity gives none
  shares: number; // held, to 0.001
  diffs: (number | null)[]; // per shown step: dollars still to put in (0 = reached, null = no cost basis)
  diffShares: (number | null)[]; // the same as shares to buy, rounded up to 0.001
  marketCapText: string;
}
export interface InvestmentTable { account: Account; steps: number[]; lines: InvestmentLine[] }

const cents = (x: number): number => Math.round(x * 100) / 100;
const up3 = (x: number): number => Math.ceil(Math.round(x * 1e9) / 1e6) / 1000;
const near3 = (x: number): number => Math.round(x * 1000) / 1000;

/** the report of one account from its positions */
export function investmentTable(account: Account, ps: readonly Position[]): InvestmentTable {
  const rows: Array<{ symbol: string; value: number; cost: number | null; price: number; cap: number; capText: string; all: number[] | null }> = [];
  ps.forEach((p) => {
    if (p.account !== account.number || p.kind !== 'position') return;
    const symbol = (p.symbol ?? '').trim();
    if (!symbol || symbol === 'SPAXX') return;
    const cost = p.costBasisTotal ?? null;
    const all = cost === null ? null : INVESTMENT_STEPS.map((n) => cents(Math.max(n - cost, 0)));
    if (all?.every((v) => v === 0)) return;
    rows.push({ symbol, value: p.currentValue ?? 0, cost, price: p.lastPrice ?? 0, cap: p.marketCap ?? 0, capText: capOf(p.marketCapText), all });
  });
  const shown = activeMultiples(rows.flatMap((r) => (r.all ? [r.all] : [])), MIN_ORDER);
  const last = shown[shown.length - 1] ?? 0;
  const lines = rows
    .map((r, i) => ({ r, i, need: r.all ? r.all[last]! : Number.MAX_VALUE }))
    .sort((a, b) => a.need - b.need || b.r.cap - a.r.cap || a.i - b.i)
    .map(({ r }): InvestmentLine => ({
      symbol: r.symbol, value: r.value, cost: r.cost, shares: r.price > 0 ? near3(r.value / r.price) : 0, marketCapText: r.capText,
      diffs: shown.map((k) => (r.all ? r.all[k]! : null)), diffShares: shown.map((k) => (!r.all ? null : r.all[k]! > 0 && r.price > 0 ? up3(r.all[k]! / r.price) : 0)),
    }));
  return { account, steps: shown.map((k) => INVESTMENT_STEPS[k]!), lines };
}

const fixed = (n: number | null, digits: number): string => (n === null ? '' : n.toFixed(digits));
/** every shown account in one CSV, an Account column first, then the columns of fidelity-reports */
export function investmentsCsv(tables: readonly InvestmentTable[]): string {
  const steps = Array.from(new Set(tables.flatMap((t) => t.steps))).sort((a, b) => a - b);
  const head = ['Account', 'Symbol', 'Current $', 'Costs $', 'Shares', 'Market cap'].concat(steps.flatMap((n) => [`$${n} Diff`, `$${n} Shares Diff`]));
  const out = [head.join(',')];
  tables.forEach((t) => t.lines.forEach((l) => {
    const pairs = steps.flatMap((n) => { const k = t.steps.indexOf(n); return k < 0 ? ['', ''] : [fixed(l.diffs[k]!, 2), fixed(l.diffShares[k]!, 3)]; });
    out.push([t.account.name.replace(/,/g, ' '), l.symbol, l.value.toFixed(2), fixed(l.cost, 2), l.shares.toFixed(3), l.marketCapText, ...pairs].join(','));
  }));
  return out.join('\n') + '\n';
}
