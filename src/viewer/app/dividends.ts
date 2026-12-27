/// <reference lib="esnext" />
// Upcoming dividends: windows, sorts, chips, yield and the pay step (split from derive.ts, review TS8)
import type { Position } from '../../shared/model';
import { addDays, addMonths } from '../../shared/dates';
import { perYear } from '../../shared/typed-columns';
import { bySymbol, securities, sum, up } from './derive';
import { isOneOf, oneOf } from '../../shared/one-of';

/**
 * Ex-dividend dates from today on, soonest first; one line per symbol with `payout` = dividend per share times the
 * shares held in the shown accounts (owner 2026-11-23: "my value of dividends, not per share"). An estimate: the shares
 * held on the ex-date decide
 */
export type Upcoming = Position & { shares: number; payout?: number };

/** One held symbol with its next earnings date (Fidelity's earnings_announcement_date, YYYY-MM-DD) */
export type UpcomingEarnings = Position & { earningsOn: string };

/** the earnings date of a position as YYYY-MM-DD: the stored ISO date, or Fidelity's "Jan-29-2027"; else undefined */
export function earningsOn(p: Position): string | undefined {
  const v = String(p.fields.earnings_announcement_date ?? '').trim();
  if (/^\d{4}-\d\d-\d\d$/.test(v)) return v;
  const m = /^([A-Za-z]{3})-(\d{1,2})-(\d{4})$/.exec(v);
  const mon = m ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1]!.toLowerCase()) : -1;
  return m && mon >= 0 ? `${m[3]}-${String(mon + 1).padStart(2, '0')}-${m[2]!.padStart(2, '0')}` : undefined;
}

/** Earnings from today (the report may come before the open) to `last`, one line per symbol, soonest first, then by symbol */
export function upcomingEarnings(ps: Position[], today: string, last: string): UpcomingEarnings[] {
  const bySym = new Map<string, UpcomingEarnings>();
  securities(ps).forEach((p) => {
    const on = earningsOn(p);
    if (on && on >= today && on <= last && !bySym.has(p.symbol)) bySym.set(p.symbol, { ...p, earningsOn: on });
  });
  return Array.from(bySym.values()).sort((a, b) => (a.earningsOn === b.earningsOn ? a.symbol.localeCompare(b.symbol) : a.earningsOn < b.earningsOn ? -1 : 1));
}

export function upcomingDividends(ps: Position[], today: string, last = addDays(today, 30)): Upcoming[] {
  // only ex dates still ahead (owner 2026-11-27: "if ex.dividends or payment date is today, this info is useless
  // because we should be buying before today, so show only if ... in future"): today's ex date can no longer be bought
  const due = securities(ps).filter((p) => p.exDate && p.exDate > today && p.exDate <= last);
  const bySymbol = new Map<string, Upcoming>();
  due.forEach((p) => {
    const cur = bySymbol.get(p.symbol);
    const shares = (cur?.shares ?? 0) + (p.quantity ?? 0);
    const first = !cur || p.exDate! < cur.exDate! ? p : cur;
    bySymbol.set(p.symbol, { ...first, shares });
  });
  return Array.from(bySymbol.values())
    .map((u) => ({ ...u, payout: u.dividendAmount !== undefined ? Math.round(u.dividendAmount * u.shares * 100) / 100 : undefined }))
    .sort((a, b) => (a.exDate! < b.exDate! ? -1 : a.exDate! > b.exDate! ? 1 : 0));
}

/**
 * How far the Upcoming dividends card looks ahead (owner 2026-11-24: "MTD 1M QTD 3M like we have on Balance", MTD by
 * default; then 3M named 1Q): to the end of this month, a month from today, to the end of this quarter, three months
 * (one quarter) from today
 */
// ahead of today MTD and QTD mean to the end of the month or the quarter (owner 2026-12-02 asked for DTM and DTQ, then
// 2026-12-09: "DTM and DTW is wrong, must be MTD and QTD"); a saved DTM or DTQ becomes MTD or QTD
export const DIV_WINDOWS = ['MTD', '1M', 'QTD', '1Q'] as const;

export type DivWindow = (typeof DIV_WINDOWS)[number];

const OLD_WINDOWS: Record<string, DivWindow> = { DTM: 'MTD', DTQ: 'QTD', '3M': '1Q' };

export const asDivWindow = (v: unknown): DivWindow => OLD_WINDOWS[String(v)] ?? oneOf(DIV_WINDOWS, v, 'MTD');

export function windowEnd(today: string, w: DivWindow): string {
  if (w === '1M') return addMonths(today, 1);
  if (w === '1Q') return addMonths(today, 3);
  const b = periodBounds(today);
  return w === 'MTD' ? b.month[1] : b.quarter[1];
}

/**
 * The paid side of the card (owner 2026-12-02: "for Past period we can have MTD which will have actual data for already
 * past pay dates, so it will tell us that amount of money was payed already"): from the first day of the month or the
 * quarter, or a month or three back, up to today
 */
export const PAST_WINDOWS = ['MTD', '1M', 'QTD', '1Q'] as const;

export type PastWindow = (typeof PAST_WINDOWS)[number];

export const asPastWindow = (v: unknown): PastWindow => oneOf(PAST_WINDOWS, v, 'MTD');

export function windowStart(today: string, w: PastWindow): string {
  if (w === '1M') return addDays(addMonths(today, -1), 1);
  if (w === '1Q') return addDays(addMonths(today, -3), 1);
  const b = periodBounds(today);
  return w === 'MTD' ? b.month[0] : b.quarter[0];
}

/** The kinds of the Upcoming card (owner 2026-12-21): dividends to come, earnings to come, or the dividends paid */
export const DIV_WHEN = ['upcoming', 'earnings', 'past'] as const;

export type DivWhen = (typeof DIV_WHEN)[number];

export const asDivWhen = (v: unknown): DivWhen => oneOf(DIV_WHEN, v, 'upcoming');

/** one order of the dividend rows, for the paid ones too (app/paid-dividends.ts) */
export const compareDividends = (s: DivSort, a: Upcoming, b: Upcoming, today: string): number => DIV_ORDER[s](a, b, today);

/**
 * What a dividend row says after its ticker (owner 2026-11-27: "TICKER % / payments a year, for example AU 5.59% / 4"):
 * the yield a year and how many times a year it pays. The yield is Fidelity's distribution rate; without it, the
 * dividend per share times the payments a year over the last price. A part that is not known is left out
 */
/** the yield a year in percent: Fidelity's distribution rate, else worked out from the dividend, the frequency and the price */
export function yieldRate(p: Pick<Position, 'distRate' | 'dividendAmount' | 'nextRegular' | 'lastPrice' | 'paymentFrequency'>): number | undefined {
  if (typeof p.distRate === 'number' && Number.isFinite(p.distRate)) return p.distRate;
  const times = perYear(p.paymentFrequency ?? '');
  const amount = regularAmount(p);
  const worked = Number.isFinite(times) && amount !== undefined && p.lastPrice ? (amount * times * 100) / p.lastPrice : undefined;
  return worked !== undefined && Number.isFinite(worked) ? worked : undefined;
}

export function yieldNote(p: Pick<Position, 'distRate' | 'dividendAmount' | 'nextRegular' | 'lastPrice' | 'paymentFrequency'>): string {
  const times = perYear(p.paymentFrequency ?? '');
  const rate = yieldRate(p);
  return [rate !== undefined ? `${rate.toFixed(2)}%` : '', Number.isFinite(times) ? String(times) : ''].filter(Boolean).join(' / ');
}

/**
 * The order of the Upcoming dividends rows (owner 2026-11-27): by the payout in dollars (the default), the yield, the
 * frequency, the ex date or the pay date, and by several at once: the first chosen orders the rows, the next one only
 * the rows the first left equal, and so on. Listed as the pills stand, left to right; the default is the rightmost
 */
const DIV_SORTS = ['payDate', 'exDate', 'frequency', 'yield', 'payout'] as const;

export type DivSort = typeof DIV_SORTS[number];

export const DEFAULT_DIV_SORTS: DivSort[] = ['payout'];

// with every pill switched off the rows stand by ex date anyway (the list is built so): that pill shows it (owner
// 2026-11-28: "lets select ex date if we deselected and $ and %")
const NO_DIV_SORTS: DivSort[] = ['exDate'];

// dollars and percent are two views of one thing, the size of the dividend: only one of them is ever chosen
const SIZE_SORTS: readonly DivSort[] = ['payout', 'yield'];

const isSize = (k: DivSort): boolean => SIZE_SORTS.indexOf(k) >= 0;

export function asDivSorts(v: unknown): DivSort[] {
  const out: DivSort[] = [];
  if (Array.isArray(v)) v.forEach((k) => {
    const known = isOneOf(DIV_SORTS, k) && out.indexOf(k) < 0;
    // a saved list with both sizes (made before they excluded each other) keeps the first of them
    if (known && !(SIZE_SORTS.indexOf(k as DivSort) >= 0 && out.some((o) => SIZE_SORTS.indexOf(o) >= 0))) out.push(k as DivSort);
  });
  // a saved list with nothing left falls to the ex date, a missing one gets the default
  return out.length ? out : Array.isArray(v) ? NO_DIV_SORTS.slice() : DEFAULT_DIV_SORTS.slice();
}

/**
 * A click on a pill (owner 2026-11-27): a chosen one is taken out; a new one is added after the chosen ones. The order
 * of the clicks IS the priority (owner 2026-11-28: "your priority for freq was higher then div % which was selected
 * before freq, and this is wrong"): the first clicked orders the rows, the next only the rows it left equal, even when
 * the first is the size of the dividend and leaves almost nothing equal. Dividends $ and Dividends % take each other's
 * place and keep that place (never both). The last chosen pill can be switched off too (owner 2026-11-28: "not select
 * another if I clicked on already selected"): it is not replaced by the other size; with none left Ex. date is chosen
 */
export function toggleDivSort(sorts: DivSort[], key: DivSort): DivSort[] {
  if (sorts.indexOf(key) >= 0) { const left = sorts.filter((k) => k !== key); return left.length ? left : NO_DIV_SORTS.slice(); }
  return isSize(key) && sorts.some(isSize) ? sorts.map((k) => (isSize(k) ? key : k)) : sorts.concat(key);
}

/**
 * The order chips as the owner sees them (owner 2026-12-01: "why these are not option but chips styled?"): the size of
 * the dividend is ONE chip, Dividends, among the order chips; whether it is in dollars or percent is a choice of one
 * apart from them (`DivSize`). A chip set in the click order; `size` stands where the size sort is
 */
export type DivChip = 'payDate' | 'exDate' | 'frequency' | 'size';

export const DIV_CHIPS: readonly DivChip[] = ['payDate', 'exDate', 'frequency', 'size'];

export type DivSize = 'payout' | 'yield';

export const divChips = (sorts: readonly DivSort[]): DivChip[] => sorts.map((k) => (isSize(k) ? 'size' : (k as DivChip)));

/** the unit the size is in: the one in the order, else the last one chosen (`kept`) */
export const divSizeOf = (sorts: readonly DivSort[], kept: DivSize): DivSize => (sorts.find(isSize) as DivSize | undefined) ?? kept;

/** a click on an order chip; the Dividends chip adds the size in the chosen unit */
export const toggleDivChip = (sorts: DivSort[], chip: DivChip, size: DivSize): DivSort[] => toggleDivSort(sorts, chip === 'size' ? divSizeOf(sorts, size) : chip);

/** the $ or % choice: the size in the order, if there, changes its unit in its place */
export const setDivSize = (sorts: readonly DivSort[], size: DivSize): DivSort[] => sorts.map((k) => (isSize(k) ? size : k));

/** the order in words for its folded chip (ui/UpcomingControls.tsx): `short` = the first chip, its unit when it is the
 * size, +n for the rest; `full` = every chip in order, for the tooltip and the screen reader */
export function divSortSummary(sorts: readonly DivSort[], nameOf: (c: DivChip) => string): { short: string; full: string } {
  const word = (k: DivSort): string => (isSize(k) ? `${nameOf('size')} ${k === 'yield' ? '%' : '$'}` : nameOf(k as DivChip));
  const words = sorts.map(word);
  return { short: `${words[0] ?? ''}${words.length > 1 ? ` +${words.length - 1}` : ''}`, full: words.join(', ') };
}

export const asDivSize = (v: unknown): DivSize => (v === 'yield' ? 'yield' : 'payout');

// bigger first; a row without the number goes last
const bigFirst = (a: number | undefined, b: number | undefined): number => {
  const x = a !== undefined && Number.isFinite(a), y = b !== undefined && Number.isFinite(b);
  return x && y ? b! - a! : x ? -1 : y ? 1 : 0;
};

// the nearest date after today first, then the later ones; today, a past or a missing date goes last
const soonFirst = (a: string | undefined, b: string | undefined, today: string): number => {
  const x = !!a && a > today, y = !!b && b > today;
  return x && y ? (a! < b! ? -1 : a! > b! ? 1 : 0) : x ? -1 : y ? 1 : 0;
};

const DIV_ORDER: Record<DivSort, (a: Upcoming, b: Upcoming, today: string) => number> = {
  payout: (a, b) => bigFirst(a.payout, b.payout),
  yield: (a, b) => bigFirst(yieldRate(a), yieldRate(b)),
  frequency: (a, b) => bigFirst(perYear(a.paymentFrequency ?? ''), perYear(b.paymentFrequency ?? '')),
  exDate: (a, b, today) => soonFirst(a.exDate, b.exDate, today),
  payDate: (a, b, today) => soonFirst(a.payDate, b.payDate, today),
};

export function sortDividends(rows: Upcoming[], sorts: DivSort[], today: string): Upcoming[] {
  // nothing chosen: the rows stay as they came, no order of ours (owner 2026-11-28: "just no needs to sort it anyhow")
  if (!sorts.length) return rows.slice();
  return rows.slice().sort((a, b) => {
    for (let i = 0; i < sorts.length; i++) { const d = DIV_ORDER[sorts[i]!](a, b, today); if (d) return d; }
    return a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0;
  });
}

/**
 * A rate of several positions as one number, for a total row (owner 2026-11-28: "Dist rate and SEC yield would be also
 * good to show similarly to Est. income", "all -- is similar to zero"): the rates weighed by what each position is
 * worth, a security without the rate counting as 0 (it pays nothing, so it pulls the number of the lot down). Cash and
 * pending activity are left out. undefined: no security to weigh
 */
export function weightedRate(ps: Position[], rate: (p: Position) => number | undefined): number | undefined {
  let top = 0;
  let bottom = 0;
  ps.forEach((p) => {
    const value = p.currentValue;
    if (p.kind !== 'position' || typeof value !== 'number' || !(value > 0)) return;
    const r = rate(p);
    if (typeof r === 'number' && Number.isFinite(r)) top += r * value;
    bottom += value;
  });
  return bottom > 0 ? Math.round((top / bottom) * 100) / 100 : undefined;
}

/** the sum of the payouts of a list of upcoming dividends */
export const payoutTotal = (rows: Upcoming[]): number => Math.round(rows.reduce((x, r) => x + (r.payout ?? 0), 0) * 100) / 100;

/** the step between two pay dates: a number of months, or a number of days (a weekly payer) */
type PayStep = number | { days: number };

export const STEPS: Record<string, PayStep> = { Weekly: { days: 7 }, Monthly: 1, Quarterly: 3, 'Semi-annually': 6, Annually: 12 };

/** the dividend per share of one payment: Fidelity's own, else the estimated annual income split by the payments a year */
export function perPayment(p: Position): number | undefined {
  if (p.dividendAmount !== undefined) return p.dividendAmount;
  const step = STEPS[p.paymentFrequency ?? ''];
  // a weekly payer pays 52 times a year
  const perYear = step === undefined ? 0 : typeof step === 'number' ? 12 / step : 52;
  return perYear && p.estAnnualIncome && p.quantity ? p.estAnnualIncome / p.quantity / perYear : undefined;
}

/** the dividend per share that repeats, what a year of payments is counted with: Fidelity's dividend, unless the dividend
 * history says it is a special one (p.nextRegular, app/payout-type.ts withRegular); undefined: none known */
export const regularAmount = (p: Pick<Position, 'dividendAmount' | 'nextRegular'>): number | undefined => (p.nextRegular === undefined ? p.dividendAmount : p.nextRegular || undefined);

/** perPayment of the next regular payment: what DRIP counts with */
export const regularPerPayment = (p: Position): number | undefined => (p.nextRegular === undefined ? perPayment(p) : p.nextRegular || undefined);

/** the calendar month, quarter and year around `today`, first and last day */
export function periodBounds(today: string): { month: [string, string]; quarter: [string, string]; year: [string, string] } {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const q = Math.floor((m - 1) / 3) * 3 + 1;
  const iso = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm - 1, dd)).toISOString().slice(0, 10);
  return { month: [iso(y, m, 1), iso(y, m + 1, 0)], quarter: [iso(y, q, 1), iso(y, q + 3, 0)], year: [iso(y, 1, 1), iso(y, 12, 31)] };
}

/**
 * The pay dates of one position inside [from, to], oldest first: its pay date stepped by `step` months up to two years
 * each way (no step: the pay date alone). Only the steps that can land inside are built (the Income card asked for 49
 * dates of a monthly payer three times on every draw): addMonths moves the month by exactly n and only clamps the day
 * inside that month, so step k falls in the month of the pay date + k * step, and the steps whose month lies outside
 * from's to to's month cannot be inside
 */
export function payDatesIn(payDate: string, step: PayStep | undefined, from: string, to: string): string[] {
  if (!step) return payDate >= from && payDate <= to ? [payDate] : [];
  if (typeof step === 'object') {
    // a weekly payer: whole weeks from the pay date, the first one inside [from, to] on
    const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;
    const days = step.days;
    const reach = Math.ceil(730 / days);
    const first = Math.max(-reach, Math.ceil((day(from) - day(payDate)) / days));
    const out: string[] = [];
    for (let k = first; k <= reach; k += 1) {
      const d = addDays(payDate, k * days);
      if (d > to) break;
      if (d >= from) out.push(d);
    }
    return out;
  }
  const reach = Math.ceil(24 / step);
  const month = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const at = month(payDate);
  const first = Math.max(-reach, Math.ceil((month(from) - at) / step));
  const last = Math.min(reach, Math.floor((month(to) - at) / step));
  const out: string[] = [];
  for (let k = first; k <= last; k += 1) {
    const d = addMonths(payDate, k * step);
    if (d >= from && d <= to) out.push(d);
  }
  return out;
}
