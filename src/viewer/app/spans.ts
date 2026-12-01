/// <reference lib="esnext" />
// The time spans of a card (owner 2026-12-01: "a panel for timeframes with multiselection MTD QTD YTD 1Y All, so if we
// selected only YTD and All we should see only two"; ADP Summary's Contributions and Dividends and earnings, Fidelity
// Summary's Income with MTD QTD YTD only): each chip on and off on its own, the shown ones always in this order,
// shortest first; none on shows every span of the card, as the ETFs and Stocks chips do (app/pair.ts). Each card keeps
// its own choice. `of`: the spans a card offers
import { periodBounds } from './derive';

export const SPANS = ['MTD', 'QTD', 'YTD', '1Y', 'All'] as const;
export type Span = (typeof SPANS)[number];

/** a saved choice back to spans in their order: anything else is dropped, no saved value is every span */
export const asSpans = (x: unknown, of: readonly Span[] = SPANS): Span[] => (Array.isArray(x) ? of.filter((s) => x.indexOf(s) >= 0) : of.slice());

/** a click on a chip: on -> off, off -> on, the result in the spans' order */
export const toggleSpan = (on: readonly Span[], s: Span, of: readonly Span[] = SPANS): Span[] => of.filter((x) => (x === s ? on.indexOf(x) < 0 : on.indexOf(x) >= 0));

/** the spans drawn: the chosen ones, or every span of the card when none is chosen */
export const shownSpans = (on: readonly Span[], of: readonly Span[] = SPANS): Span[] => (on.length ? of.filter((s) => on.indexOf(s) >= 0) : of.slice());
/** the spans of Fidelity Summary's Income: this month, quarter and year */
export const INCOME_SPANS: readonly Span[] = ['MTD', 'QTD', 'YTD'];

/**
 * The days of a span, ISO from and to, both included: the calendar month, quarter and year of today (their ends lie
 * ahead, nothing is dated there yet), the last year up to today (a day after the same day a year ago), everything
 */
export function spanBounds(s: Span, today: string): [string, string] {
  const b = periodBounds(today);
  if (s === 'MTD') return b.month;
  if (s === 'QTD') return b.quarter;
  if (s === 'YTD') return b.year;
  if (s === 'All') return ['0000-01-01', '9999-12-31'];
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  // the same day a year ago, Feb 29 -> Feb 28 (its month's last day), then the day after it
  const ago = Math.min(d, new Date(Date.UTC(y - 1, m, 0)).getUTCDate());
  return [new Date(Date.UTC(y - 1, m - 1, ago + 1)).toISOString().slice(0, 10), today];
}
