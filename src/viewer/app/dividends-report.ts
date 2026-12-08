/// <reference lib="esnext" />
// Fidelity Reports, Dividends (owner 2026-12-01: "next Dividends report"): the report of fidelity-reports
// (`dividendsReport`, scio-examples' BuildFidelityAccountsDividendsScioApp), from the positions the viewer has. Per
// account: for each position that pays (a distribution yield, a known frequency, a price, a value and a cost basis), how
// much more to put in so one payment buys 0.001 share (1x), 2x, 3x ... 100000x as many; the multiples shown are the ones
// some position still needs, up to the first one every position needs; the positions by the first of them, the smallest
// first. Plain numbers instead of the decimals there: dollars to the cent, shares rounded up to 0.001 (a tiny float
// error never pushes a share count over a step)
import type { Account, Position } from '../../shared/model';

export const DIVIDEND_MULTIPLIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 50, 100, 200, 300, 500, 1000, 2000, 3000, 5000, 10000, 20000, 30000, 50000, 100000];
const FREQUENCY: Record<string, number> = { Annually: 1, Annual: 1, 'Semi-annually': 2, 'Semi-Annual': 2, Semiannually: 2, 'Semi Annually': 2, Quarterly: 4, Monthly: 12, Weekly: 52 };

export interface DividendLine {
  symbol: string;
  yieldPct: number; // the distribution yield, %
  value: number; // current value $
  costOfStep: number; // 0.001 share at the last price
  baseline: number; // the smaller of value and cost basis
  shares: number; // held, to 0.001
  diffs: number[]; // per shown multiple: dollars still to put in (0 = already there)
  diffShares: number[]; // the same as shares to buy, rounded up to 0.001
  marketCapText: string;
}
export interface DividendTable { account: Account; multiples: number[]; lines: DividendLine[] }

const cents = (x: number): number => Math.round(x * 100) / 100;
const up3 = (x: number): number => Math.ceil(Math.round(x * 1e9) / 1e6) / 1000;
const near3 = (x: number): number => Math.round(x * 1000) / 1000;
/** Fidelity's market cap words to the money in them: "Large cap ($234.93B)" -> "234.93B" (fidelity-reports formatMarketCap) */
export const capOf = (text: string | undefined): string => /\$\s*([\d,.]+\s*[KMBT]?)/i.exec(text ?? '')?.[1]?.replace(/\s/g, '') ?? '';

/**
 * The steps to show (fidelity-reports `activeColumnLabels`), indexes into each position's list of what it still needs:
 * kept while some position needs at least `min`, stopping after the first one no position has reached yet. Dividends
 * keeps any cent, Investments a step worth a $1 order
 */
export function activeMultiples(needs: ReadonlyArray<readonly number[]>, min = 0.01): number[] {
  const kept: number[] = [];
  const steps = needs.reduce((n, d) => Math.max(n, d.length), 0);
  for (let i = 0; i < steps; i++) {
    const values = needs.map((d) => d[i]!);
    if (values.some((v) => v >= min)) {
      kept.push(i);
      if (!values.some((v) => v === 0)) break;
    }
  }
  return kept;
}

/** the report of one account from its positions */
export function dividendTable(account: Account, ps: readonly Position[]): DividendTable {
  const rows: Array<Omit<DividendLine, 'diffs' | 'diffShares'> & { all: number[]; price: number }> = [];
  ps.forEach((p) => {
    if (p.account !== account.number || p.kind !== 'position') return;
    const symbol = (p.symbol ?? '').trim();
    const yieldPct = p.distRate ?? 0;
    const frequency = FREQUENCY[(p.paymentFrequency ?? '').trim()];
    const price = p.lastPrice ?? 0;
    const cost = p.costBasisTotal ?? 0;
    const value = p.currentValue ?? 0;
    if (!symbol || symbol === 'SPAXX' || !(yieldPct > 0) || !frequency || !(price > 0) || cost === 0 || value === 0) return;
    const costOfStep = price * 0.001;
    const needed = (costOfStep * frequency) / (yieldPct / 100);
    const all = DIVIDEND_MULTIPLIERS.map((n) => cents(Math.max(needed * n - value, 0)));
    if (all.every((v) => v === 0)) return;
    rows.push({ symbol, yieldPct, value, costOfStep: cents(costOfStep), baseline: Math.min(value, cost), shares: near3(value / price), marketCapText: capOf(p.marketCapText), all, price });
  });
  const shown = activeMultiples(rows.map((r) => r.all));
  const first = shown[0] ?? 0;
  const lines = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.all[first]! - b.r.all[first]! || a.i - b.i)
    .map(({ r }): DividendLine => ({
      symbol: r.symbol, yieldPct: r.yieldPct, value: r.value, costOfStep: r.costOfStep, baseline: r.baseline, shares: r.shares, marketCapText: r.marketCapText,
      diffs: shown.map((k) => r.all[k]!), diffShares: shown.map((k) => (r.all[k]! > 0 ? up3(r.all[k]! / r.price) : 0)),
    }));
  return { account, multiples: shown.map((k) => DIVIDEND_MULTIPLIERS[k]!), lines };
}

/** every shown account in one CSV, an Account column first; the columns of fidelity-reports after it */
export function dividendsCsv(tables: readonly DividendTable[]): string {
  const multiples = Array.from(new Set(tables.flatMap((t) => t.multiples))).sort((a, b) => a - b);
  const head = ['Account', 'Symbol', 'Yield %', 'Value $', '0.001 Costs $', 'Baseline $', 'Shares'].concat(multiples.flatMap((n) => [`${n}x Diff $`, `${n}x Diff Shares`]), ['Market cap']);
  const out = [head.join(',')];
  tables.forEach((t) => t.lines.forEach((l) => {
    const pairs = multiples.flatMap((n) => { const k = t.multiples.indexOf(n); return k < 0 ? ['', ''] : [l.diffs[k]!.toFixed(2), l.diffShares[k]!.toFixed(3)]; });
    out.push([t.account.name.replace(/,/g, ' '), l.symbol, l.yieldPct.toFixed(2), l.value.toFixed(2), l.costOfStep.toFixed(2), l.baseline.toFixed(2), l.shares.toFixed(3), ...pairs, l.marketCapText].join(','));
  }));
  return out.join('\n') + '\n';
}
