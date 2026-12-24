/// <reference lib="esnext" />
// The money-weighted return (XIRR) of dated money flows, pure: the Portfolio card of Metrics, the same money put into an
// index, and the XIRR columns of Positions use this one rule. The sign is the investor's: minus = money put in, plus =
// money got back (a sale, a dividend, what is held on the last day)
import { closeOn, type SymbolCloses } from '../../shared/closes';
import { dayGap, sinceBase, type Point } from '../../shared/history';
import type { Flow } from './pnl';

/** the days of a year in the rate, as in the XIRR of a spreadsheet */
export const YEAR_DAYS = 365;
/** a span this many days short of a year still counts as one: its first day may be a weekend or a holiday with no balance */
export const YEAR_SLACK = 5;
/** pct: percent units, a year when `annual`, else of the whole span; days: from the first money to the last day */
export interface Xirr { pct: number; annual: boolean; days: number }

/** a rate over fewer days than a year is the return of the span itself, never blown up to a year */
export const isAnnual = (days: number): boolean => days >= YEAR_DAYS - YEAR_SLACK;
/** the growth of a span in percent as a yearly rate */
export const perYear = (pct: number, days: number): number => (Math.pow(1 + pct / 100, YEAR_DAYS / days) - 1) * 100;

// the logarithm of the growth over the span is looked for between these, in steps that part two answers
const REACH = 30;
const STEP = 0.25;
const HALVINGS = 60;

/**
 * XIRR: the one rate at which every flow, moved to the first day, adds up to 0 (sum of net / (1 + r) ^ (days / 365)).
 * Looked for as the growth of the whole span, so a few days do not turn into huge numbers on the way; under a year the
 * growth itself is the answer (`annual` false). Nothing ever got back = -100%. Null when there is no answer: no money put
 * in, no time between the first and the last flow, no rate that fits, or more than one that does
 */
export function xirr(flows: readonly Flow[]): Xirr | null {
  const byDay = new Map<string, number>();
  flows.forEach((f) => byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.net));
  const all = Array.from(byDay.keys()).sort();
  const days = all.slice(Math.max(0, all.findIndex((d) => Math.abs(byDay.get(d)!) > 1e-9)));
  const first = days[0];
  const span = first ? dayGap(first, days[days.length - 1]!) : 0;
  const nets = days.map((d) => byDay.get(d)!);
  if (!(span > 0) || !nets.every((n) => Number.isFinite(n)) || !nets.some((n) => n < 0)) return null;
  const annual = isAnnual(span);
  if (!nets.some((n) => n > 0)) return { pct: -100, annual, days: span };
  const at = days.map((d) => dayGap(first!, d) / span);
  const worth = (x: number): number => nets.reduce((s, n, i) => s + n * Math.exp(-x * at[i]!), 0);
  const roots: number[] = [];
  let a = -REACH;
  let fa = worth(a);
  for (let k = 1; k <= (2 * REACH) / STEP && roots.length < 2; k += 1) {
    const b = -REACH + k * STEP;
    const fb = worth(b);
    if (fa === 0) roots.push(a);
    else if (fb !== 0 && fa < 0 !== fb < 0) {
      let lo = a;
      let hi = b;
      for (let n = 0; n < HALVINGS; n += 1) {
        const mid = (lo + hi) / 2;
        if (worth(mid) < 0 === fa < 0) lo = mid; else hi = mid;
      }
      roots.push((lo + hi) / 2);
    }
    a = b;
    fa = fb;
  }
  if (roots.length !== 1) return null;
  const growth = (Math.exp(roots[0]!) - 1) * 100;
  return { pct: annual ? perYear(growth, span) : growth, annual, days: span };
}

/**
 * The money of a portfolio from its last balance on or before `from` (its first one when
 * it is younger, sinceBase): that balance as put in, then every deposit (minus)
 * and withdrawal (plus) after that day; `end` = the last balance. `flows` is what came into the accounts, plus = in, with
 * the opening of an account that came later (pnl.ts fidelityFlows). Null under two balances
 */
export function portfolioMoney(points: readonly Point[], flows: readonly Flow[], from: string): { money: Flow[]; end: Point } | null {
  const shown = sinceBase(points, from);
  const start = shown[0];
  const end = shown[shown.length - 1];
  if (!start || !end || shown.length < 2) return null;
  const moved = flows.filter((f) => f.date > start.date && f.date <= end.date && f.net !== 0).map((f) => ({ date: f.date, net: -f.net }));
  return { money: [{ date: start.date, net: -start.value }, ...moved].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)), end };
}

/** XIRR of the money and what it is worth on the last day */
export const moneyXirr = (m: { money: readonly Flow[]; end: Point }): Xirr | null => xirr(m.money.concat({ date: m.end.date, net: m.end.value }));

/**
 * The XIRR of the same money put into an index instead: every flow buys or sells units at the close of its day (the last
 * one at most a week before it), the units left are sold at the close of the last day. Null when a close is missing or the
 * withdrawals took out more than the index would have had
 */
export function sameMoneyXirr(m: { money: readonly Flow[]; end: Point }, series: SymbolCloses | undefined): Xirr | null {
  let units = 0;
  for (const f of m.money) {
    const c = closeOn(series, f.date);
    if (!c) return null;
    units -= f.net / c.close;
    if (units < -1e-6) return null;
  }
  const last = closeOn(series, m.end.date);
  return last ? xirr(m.money.concat({ date: m.end.date, net: units * last.close })) : null;
}
