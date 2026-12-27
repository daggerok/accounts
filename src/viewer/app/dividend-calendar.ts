/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { addDays, addMonths } from '../../shared/dates';
import type { Txn } from '../../shared/transactions';
import { securities } from './derive';
import type { DividendHistory } from '../../shared/dividend-history';
import { closeSymbol } from '../../shared/closes';
import { perYear } from '../../shared/typed-columns';
import { yieldRate } from './dividends';
import { isDividend } from './div-analytics';
import { REGULAR, SPECIAL, UNKNOWN, comingPays, payoutTypes } from './payout-type';

// The Dividend calendar page (owner 2026-12-21, after Snowball): the dividends of a year as a list of payments, then
// summed by month and by day. Every number comes from what the app already has, like Future payments of the Dividends
// analytics page: the positions (Fidelity's pay date, dividend per share, frequency, annual income) and the transactions
// history (the dividends really paid). Status: `received` = a dividend of the history; `declared` = the payment on
// Fidelity's own pay date with Fidelity's own dividend per share; `estimated` = every later payment, the pay date stepped
// by the frequency (and any payment whose amount is worked out from the annual income). The payout type (Regular,
// Special; owner 2026-12-27) comes from Fidelity's dividend history (app/payout-type.ts), the frequency from the position;
// what is not known is UNKNOWN. Ex-dividend dates (owner 2026-12-22) are
// marks of their own, never payments: only Fidelity's own ex date of a position, as the Upcoming card, never stepped. Pure: ui/DividendCalendar.tsx only draws

const cents = (n: number): number => Math.round(n * 100) / 100;

export const STATUSES = ['received', 'declared', 'estimated'] as const;
export type Status = (typeof STATUSES)[number];

/** one dividend of one symbol on one day, summed across the shown accounts; `rate`: the yield a year in percent, when known */
export interface CalPayment { symbol: string; description: string; date: string; usd: number; status: Status; type: string; frequency: string; rate?: number; exDate?: string }

/** an ex-dividend date of one symbol, summed across the shown accounts; no money of it enters any total */
export interface ExDate { symbol: string; description: string; date: string; type: string; frequency: string; payDate?: string; payout?: number }

/** Fidelity's ex dates inside [from, to]; the pay date and the payout (dividend per share times the shares, as the
 * Upcoming card) only when Fidelity gives them, a pay date before the ex date belongs to another dividend */
export function exDates(ps: readonly Position[], from: string, to: string, history: DividendHistory = {}): ExDate[] {
  const by = new Map<string, ExDate>();
  securities([...ps]).forEach((p) => {
    if (!p.exDate || p.exDate < from || p.exDate > to) return;
    const k = `${p.symbol}|${p.exDate}`;
    const cur = by.get(k);
    const own = p.dividendAmount !== undefined && p.quantity ? p.dividendAmount * p.quantity : undefined;
    const payout = own === undefined ? cur?.payout : cents((cur?.payout ?? 0) + own);
    // the type of the dividend that goes ex that day; two of different types on one day: not told apart
    const types = new Set((history[closeSymbol(p.symbol)] ?? []).filter((r) => r.exDate === p.exDate).map((r) => r.type));
    by.set(k, { symbol: p.symbol, description: p.description, date: p.exDate, type: types.size === 1 ? Array.from(types)[0]! : UNKNOWN, frequency: p.paymentFrequency ?? cur?.frequency ?? UNKNOWN, payDate: p.payDate && p.payDate >= p.exDate ? p.payDate : cur?.payDate, payout });
  });
  return Array.from(by.values()).sort((a, b) => (a.date === b.date ? a.symbol.localeCompare(b.symbol) : a.date < b.date ? -1 : 1));
}

const key = (p: CalPayment): string => `${p.symbol}|${p.date}|${p.status}|${p.type}`;
const sortPayments = (a: CalPayment, b: CalPayment): number => (a.date === b.date ? a.symbol.localeCompare(b.symbol) : a.date < b.date ? -1 : 1);

/** the first day of the month `n` months from the month of `today` (n may be negative) */
export const monthStart = (today: string, n: number): string => addMonths(`${today.slice(0, 7)}-01`, n);

/** the 12 calendar months of the period, `offset` months from the one of `today` (0: this month on, "one year ahead") */
export function yearMonths(today: string, offset: number): string[] {
  return Array.from({ length: 12 }, (_, i) => monthStart(today, offset + i).slice(0, 7));
}

/** how far ahead the arrows go: a year; back they go as far as the history does (earliestOffset) */
export const MAX_OFFSET = 12;
export const clampOffset = (n: number, min: number): number => Math.max(min, Math.min(MAX_OFFSET, n));

/** how many months the month `month` (`YYYY-MM`) is after the one of `today` (negative: before) */
const monthsFrom = (today: string, month: string): number => (Number(month.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(month.slice(5, 7)) - Number(today.slice(5, 7));

/** the month of the first dividend of the shown accounts as an offset from this one (owner 2026-12-22: "so we will be
 * able to move back and forth"); 0 with none read */
export function earliestOffset(rows: readonly Txn[], numbers: ReadonlySet<string>, today: string): number {
  const first = rows.reduce((d, t) => (numbers.has(t.account) && t.date < d && isDividend(t) ? t.date : d), today);
  return monthsFrom(today, first.slice(0, 7));
}

/**
 * The dividends of [from, to]: the ones of the history up to today, the ones to come from today on (each position's
 * pay date stepped by its frequency, the dividend per share times the shares held now). A payment due today that the
 * account's history already has is received, not to come. One line per symbol, day, status and type; a position with no pay
 * date or no amount known is left out
 */
export function calendarPayments(ps: readonly Position[], rows: readonly Txn[], numbers: ReadonlySet<string>, today: string, from: string, to: string, history: DividendHistory = {}): CalPayment[] {
  const by = new Map<string, CalPayment>();
  const add = (p: CalPayment): void => { const k = key(p); const cur = by.get(k); by.set(k, cur ? { ...cur, usd: cur.usd + p.usd, rate: cur.rate ?? p.rate } : p); };
  const own = securities([...ps]);
  const named = new Map(own.map((p) => [p.symbol, p] as const));
  const frequency = (p?: Position): string => p?.paymentFrequency ?? UNKNOWN;
  const types = payoutTypes(rows.filter((t) => numbers.has(t.account)), ps, history);
  rows.forEach((t) => {
    if (!numbers.has(t.account) || t.date < from || t.date > to || t.date > today || !isDividend(t)) return;
    const p = named.get(t.symbol);
    add({ symbol: t.symbol, description: p?.description ?? '', date: t.date, usd: t.net, status: 'received', type: types.get(t) ?? UNKNOWN, frequency: frequency(p), rate: p ? yieldRate(p) : undefined });
  });
  const first = from > today ? from : today;
  const paidToday = new Set(rows.filter((t) => t.date === today && isDividend(t)).map((t) => `${t.account}|${t.symbol}`));
  own.forEach((p) => {
    if (!p.quantity) return;
    comingPays(p, history, first, to).forEach((c) => {
      if (c.date === today && paidToday.has(`${p.account}|${p.symbol}`)) return;
      add({ symbol: p.symbol, description: p.description, date: c.date, usd: c.per * p.quantity!, status: c.declared ? 'declared' : 'estimated', type: c.type, frequency: frequency(p), rate: yieldRate(p) });
    });
  });
  // the payment on the pay date Fidelity gives carries the ex date of that dividend
  const exOf = new Map(own.filter((p) => p.exDate && p.payDate && p.payDate >= p.exDate).map((p) => [`${p.symbol}|${p.payDate}`, p.exDate!] as const));
  return Array.from(by.values()).map((p) => ({ ...p, usd: cents(p.usd), exDate: exOf.get(`${p.symbol}|${p.date}`) })).sort(sortPayments);
}

/** the payments of the chosen statuses; an empty choice shows all */
export const byStatus = (ps: readonly CalPayment[], status: Status | 'all'): CalPayment[] => (status === 'all' ? [...ps] : ps.filter((p) => p.status === status));

export const ALL = 'all';
/** the choice of the pills for a type or a frequency that is not known (an empty value is no choice) */
export const UNKNOWN_CHOICE = 'unknown';
export const choiceOf = (v: string): string => v || UNKNOWN_CHOICE;
/** the choices of the Type pills: always All, Regular, Special and Unknown, between them any other type the data has; `kept`, a saved choice the period has nothing of, stays in the row */
export function typeChoices(ps: ReadonlyArray<{ type: string }>, kept?: string): string[] {
  const fixed = [ALL, REGULAR, SPECIAL, UNKNOWN_CHOICE];
  const more = Array.from(new Set(ps.map((p) => choiceOf(p.type)).concat(kept || ALL))).filter((x) => !fixed.includes(x)).sort();
  return [ALL, REGULAR, SPECIAL, ...more, UNKNOWN_CHOICE];
}
/** the choices of the Frequency pills: All, the frequencies of the payments from the most often paid, Unknown */
export function frequencyChoices(ps: ReadonlyArray<{ frequency: string }>, kept?: string): string[] {
  const often = (f: string): number => perYear(f) || 0;
  const found = Array.from(new Set(ps.map((p) => choiceOf(p.frequency)).concat(kept || ALL))).filter((x) => x !== ALL && x !== UNKNOWN_CHOICE);
  return [ALL, ...found.sort((a, b) => often(b) - often(a) || a.localeCompare(b)), UNKNOWN_CHOICE];
}
/** the payments or ex dates of a type and a frequency */
export const byPayout = <T extends { type: string; frequency: string }>(xs: readonly T[], type: string, frequency: string): T[] =>
  xs.filter((x) => (type === ALL || choiceOf(x.type) === type) && (frequency === ALL || choiceOf(x.frequency) === frequency));

/** one month of the bars: the dollars of each status, `usd` their sum */
export interface MonthSums { month: string; usd: number; received: number; declared: number; estimated: number }

/** every month of the period with its dollars by status, 0 where nothing is paid */
export function monthSums(ps: readonly CalPayment[], months: readonly string[]): MonthSums[] {
  const out = new Map<string, MonthSums>(months.map((m) => [m, { month: m, usd: 0, received: 0, declared: 0, estimated: 0 }]));
  ps.forEach((p) => { const m = out.get(p.date.slice(0, 7)); if (m) { m[p.status] = cents(m[p.status] + p.usd); m.usd = cents(m.usd + p.usd); } });
  return Array.from(out.values());
}

/** the dollars of the payments */
export const total = (ps: readonly CalPayment[]): number => cents(ps.reduce((s, p) => s + p.usd, 0));

/** the left stats: the estimated annual income (Fidelity's) as a month and a day, and what is still to come in the period */
export function stats(annual: number, ps: readonly CalPayment[]): { annual: number; monthly: number; daily: number; toReceive: number } {
  return { annual, monthly: cents(annual / 12), daily: cents(annual / 365), toReceive: total(ps.filter((p) => p.status !== 'received')) };
}

/** a day of the month grid; `inMonth` is false for the days of the neighbour months that fill the first and last week */
export interface Cell { date: string; inMonth: boolean }

/** the weeks of a month (`YYYY-MM`), Sunday first, whole weeks: 4 to 6 rows of 7 days */
export function monthGrid(month: string): Cell[][] {
  const first = `${month}-01`;
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay();
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const rows = Math.ceil((lead + days) / 7);
  const start = addDays(first, -lead);
  return Array.from({ length: rows }, (_, w) => Array.from({ length: 7 }, (_, d) => { const date = addDays(start, w * 7 + d); return { date, inMonth: date.slice(0, 7) === month }; }));
}

/** the payments of each day of a month, and the day's sum */
export function dayPayments(ps: readonly CalPayment[], month: string): Map<string, { payments: CalPayment[]; usd: number }> {
  const out = new Map<string, { payments: CalPayment[]; usd: number }>();
  ps.filter((p) => p.date.slice(0, 7) === month).forEach((p) => { const d = out.get(p.date) ?? { payments: [], usd: 0 }; d.payments.push(p); d.usd = cents(d.usd + p.usd); out.set(p.date, d); });
  return out;
}

/** a month stepped by `n`: past the edge of the twelve months the period moves with it; it stops at `min` months back
 * (earliestOffset) and at the last month of the furthest period ahead */
export function stepMonth(month: string, n: number, today: string, offset: number, min: number): { month: string; offset: number } {
  const to = addMonths(`${month}-01`, n).slice(0, 7);
  const at = monthsFrom(today, to);
  if (at < min || at > MAX_OFFSET + 11) return { month, offset };
  return { month: to, offset: at < offset ? at : at > offset + 11 ? clampOffset(at - 11, min) : offset };
}

/** the ex dates of a month that no payment of the month already carries (the List view shows them on their own) */
export const exOnly = (exs: readonly ExDate[], payments: readonly CalPayment[], month: string): ExDate[] =>
  exs.filter((e) => e.date.slice(0, 7) === month && !payments.some((p) => p.symbol === e.symbol && p.exDate === e.date));

/** the month the calendar opens on: this month while the period has it, else the period's first */
export const openMonth = (today: string, months: readonly string[]): string => (months.includes(today.slice(0, 7)) ? today.slice(0, 7) : months[0]!);

/** the day whose payments a phone lists under the compact month: the tapped one while it is in the month, else of the
 * days with a payment or an ex date (`marked`): today, else the next one after it, else the latest before it; a month
 * without today opens on its first. null: a month with nothing */
export function pickDay(month: string, today: string, marked: Iterable<string>, picked: string | null): string | null {
  if (picked?.startsWith(month)) return picked;
  const days = Array.from(marked).filter((d) => d.startsWith(month)).sort();
  return days.find((d) => !today.startsWith(month) || d >= today) ?? days.at(-1) ?? null;
}

/** a day's sum in a narrow cell of a phone: whole dollars below $10,000, thousands or millions from there, so it never
 * needs more than six characters; the full sum stands in the list of the day */
export function cellSum(usd: number): string {
  const n = Math.round(usd);
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a < 10_000) return `${sign}$${a.toLocaleString('en-US')}`;
  const [v, unit] = a < 999_500 ? [a / 1000, 'K'] : [a / 1_000_000, 'M'];
  return `${sign}$${v < 99.95 ? Number(v.toFixed(1)) : Math.round(v)}${unit}`;
}
