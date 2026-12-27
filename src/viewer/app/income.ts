/// <reference lib="esnext" />
// Income of a period from pay dates and from the transactions, and its median (split from derive.ts, review TS8)
import type { Account, Position } from '../../shared/model';
import { incomeReceived, isIncome, type TxnStore } from '../../shared/transactions';
import { incomeTax, type IncomeTax } from './income-tax';
import { type Kind, type SecurityKind, isOne, ofKind, securities, securityKind } from './derive';
import type { DividendHistory } from '../../shared/dividend-history';
import { comingPays } from './payout-type';

/**
 * Dividends paid and still to come in [from, to] (owner 2026-11-24: Income 1Q and 1M, "will/was in total this current
 * Q/month"). Fidelity gives one pay date per position (the last or the next) and the frequency; the other pay dates are
 * that date stepped by the frequency, each paying the dividend per share times the shares held now. An estimate: past
 * payments come from the shares held today until the transactions history is read. A special dividend counts once, the
 * others step from the last regular one (app/payout-type.ts comingPays)
 */
export function incomeIn(ps: Position[], from: string, to: string, today: string, history: DividendHistory = {}): { paid: number; coming: number; total: number } {
  let paid = 0;
  let coming = 0;
  securities(ps).forEach((p) => {
    if (p.dividendAmount === undefined || !p.quantity) return;
    comingPays(p, history, from, to).forEach((c) => {
      if (c.date <= today) paid += c.per * p.quantity!; else coming += c.per * p.quantity!;
    });
  });
  const r = (x: number) => Math.round(x * 100) / 100;
  return { paid: r(paid), coming: r(coming), total: r(paid + coming) };
}

/**
 * Income of a period as facts and plan (owner 2026-11-24: "we want to know facts and what is planned and then see how
 * facts aligned in progress with planned"): received = the dividends and interest paid in, from the transactions
 * history (null until every shown account was read); planned = received + what still comes at today's holdings.
 * Funds or Stocks keep the rows whose symbol is held as that kind; a symbol no longer held counts for every security only
 */
// `tax`: the received money by how it is taxed (app/income-tax.ts), null until the history is read
export interface IncomeFacts { received: number | null; coming: number; planned: number; tax: IncomeTax | null }

/**
 * The median money of a calendar month, quarter or year (owner 2026-12-02: "lets maybe use not average but median as its
 * more correct", "include 1 full year for 2025 already", then "use median for month and quarter too"): the periods
 * from the one of the first payment to the last one that is over, each with the money of all shown accounts; the
 * median of their sums (two in the middle: their mean), so a first period paid only in part pulls the result less than
 * in an average. null while the first payment is in the current period, or until every shown account's history is
 * read. The Funds and Stocks chips keep what Income keeps
 */
export type MedianSpan = 'M' | 'Q' | 'Y';

export interface PeriodMedian { usd: number; from: string; to: string; n: number }

const SPAN_MONTHS: Record<MedianSpan, number> = { M: 1, Q: 3, Y: 12 };

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const periodName = (span: MedianSpan, y: number, m: number): string => (span === 'Y' ? String(y) : span === 'Q' ? `Q${(m + 2) / 3} ${y}` : `${MONTH_NAMES[m - 1]} ${y}`);

export function incomeMedian(store: TxnStore | null, accounts: Account[], ps: Position[], kind: Kind, today: string, span: MedianSpan): PeriodMedian | null {
  const nums = accounts.map((a) => a.number);
  if (!store || !nums.length || nums.some((n) => !store.synced[n])) return null;
  const shown = new Set(nums);
  const keep = kindKeep(ps, kind);
  const first = store.rows.reduce((m, t) => (shown.has(t.account) && isIncome(t) && t.net !== 0 && keep(t) && (!m || t.date < m) ? t.date : m), '');
  if (!first) return null;
  const step = SPAN_MONTHS[span];
  const startOf = (d: string): [number, number] => [Number(d.slice(0, 4)), Math.floor((Number(d.slice(5, 7)) - 1) / step) * step + 1];
  const iso = (y: number, m: number, day: number): string => new Date(Date.UTC(y, m - 1, day)).toISOString().slice(0, 10);
  let [y, m] = startOf(first);
  const [cy, cm] = startOf(today);
  const sums: number[] = [];
  const names: string[] = [];
  while (y < cy || (y === cy && m < cm)) {
    sums.push(incomeReceived(store.rows, shown, iso(y, m, 1), iso(y, m + step, 0), keep));
    names.push(periodName(span, y, m));
    m += step;
    if (m > 12) { m -= 12; y += 1; }
  }
  return sums.length ? { usd: median(sums), from: names[0]!, to: names[names.length - 1]!, n: sums.length } : null;
}

/** the middle of some numbers (two in the middle: their mean), to the cent */
export function median(xs: readonly number[]): number {
  const s = xs.slice().sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  const v = s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
  return Math.round(v * 100) / 100;
}

/** the payments the Funds or Stocks chips keep: of a ticker held as that kind; All keeps every one, sold tickers too */
export function kindKeep(ps: Position[], kind: Kind): (t: { symbol: string }) => boolean {
  if (!isOne(kind)) return () => true;
  const kinds = new Map(securities(ps).map((p) => [p.symbol, securityKind(p)] as [string, SecurityKind]));
  return (t) => kinds.get(t.symbol) === kind;
}

export function incomeFacts(store: TxnStore | null, accounts: Account[], ps: Position[], kind: Kind, from: string, to: string, today: string, history: DividendHistory = {}): IncomeFacts {
  const est = incomeIn(ofKind(ps, kind), from, to, today, history);
  const coming = est.coming;
  const nums = accounts.map((a) => a.number);
  // no facts yet: the plan is the whole period at today's holdings, as before the history was read
  if (!store || !nums.length || nums.some((n) => !store.synced[n])) return { received: null, coming, planned: est.total, tax: null };
  const keep = kindKeep(ps, kind);
  const until = today < to ? today : to;
  const received = incomeReceived(store.rows, new Set(nums), from, until, keep);
  return { received, coming, planned: Math.round((received + coming) * 100) / 100, tax: incomeTax(store.rows, accounts, from, until, keep) };
}
