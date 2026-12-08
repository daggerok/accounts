/// <reference lib="esnext" />
// The words of the candle columns PDL % ... PYH %, ATH % and Sweep (owner 2026-12-07, plan swing-low-screener): names,
// header hints with filter examples, the cell and chip tooltips, functions so a switch of the language takes effect
// (like RANGE_HINT in ui/RangeHints.ts). Every t() key is a plain literal (i18n.test.ts). The names are the same codes
// in both languages; the words are in the tooltips
import type { Position } from '../../shared/model';
import { periodEnd, type Level, type Sweep, type Timeframe } from '../../shared/price-candles';
import { t } from '../app/i18n';
import { RANGE_SOURCE } from './RangeHints';
import { siteDate, usd } from '../app/format';

/** the column name of a level: `PWL %` = the previous week's low */
export const levelLabel = (tf: Timeframe, side: 'L' | 'H'): string => `P${tf}${side} %`;
export const ATH_LABEL = 'ATH %';
export const SWEEP_LABEL = 'Sweep';

/** "the previous week" in the case the sentences need ("of" in English, the genitive in Russian) */
const PREVIOUS = (): Record<Timeframe, string> => ({ D: t('the previous day'), W: t('the previous week'), M: t('the previous month'), Q: t('the previous quarter'), Y: t('the previous year') });
/** "the week before" the closed one, in the same case */
const BEFORE = (): Record<Timeframe, string> => ({ D: t('the day before'), W: t('the week before'), M: t('the month before'), Q: t('the quarter before'), Y: t('the year before') });
/** the closed candle with its dates, as "in {closed}" reads */
const CLOSED = (tf: Timeframe, dates: string): string => ({ D: t('the day {dates}', { dates }), W: t('the week {dates}', { dates }), M: t('the month {dates}', { dates }), Q: t('the quarter {dates}', { dates }), Y: t('the year {dates}', { dates }) })[tf];

/** the dates of a candle: one day, or its first and last calendar day */
export const candleDates = (tf: Timeframe, start: string): string => (tf === 'D' ? siteDate(start) : `${siteDate(start)} - ${siteDate(periodEnd(tf, start))}`);

const CAVEAT = (): string => t("Prices are not dividend adjusted: a payout's ex-date drop can look like a swept low");
const CLOSES = (): string => t('Closes only: a move inside a day that closed back is not seen');

/** the header hint of a level column, one thought a line, then the filter examples (the shape of the range hints) */
export const LEVEL_HINT = (tf: Timeframe, side: 'L' | 'H'): string => {
  const name = levelLabel(tf, side);
  const prev = PREVIOUS()[tf];
  return [
    side === 'L'
      ? t('{name} - how far the last price is from the low of {prev}: its lowest daily close. Negative = under it now', { name, prev })
      : t('{name} - how far the last price is from the high of {prev}: its highest daily close. Positive = above it now', { name, prev }),
    ...(tf === 'D' ? [t('A day has one close, so PDL % and PDH % are the same number')] : []),
    CLOSES(),
    t('Filter examples:'),
    ...(side === 'L'
      ? [t('<0 - under the low of {prev} now', { prev }), t('0..2 - within 2% above it'), t('Sort ascending: the deepest first')]
      : [t('>0 - above the high of {prev} now', { prev }), t('-2..0 - within 2% under it'), t('Sort descending: the furthest above it first')]),
    CAVEAT(),
  ].join('\n');
};

/** the header hint of ATH % (pattern candles-feed rule 5: the ATH by closes the feed knows, never above 0) */
export const ATH_HINT = (): string => [
  t('ATH % - how far the last price is under the all-time high: the highest daily close the feed knows, this month counted. 0 = at a new high now'),
  t("For a fund from Fidelity's price history it is the 10Y high: the highest close of 10 years"),
  CLOSES(),
  t('Filter examples:'),
  t('=0 - at an all-time high now'),
  t('-5..0 - within 5% under it'),
  CAVEAT(),
].join('\n');

/** the header hint of Sweep */
export const SWEEP_HINT = (): string => [
  t('Sweep - the last closed candle went past the level of the candle before it and closed back. PWL = last week dipped under the low of the week before and closed back above it: a buy-the-dip candidate. PWH, ATH = went above and closed back below: consider taking part of the profit'),
  t('W M Q Y = week, month, quarter, year; L = low, H = high. A day has one close, so it never sweeps. Hover a chip for its level, dates and close'),
  t('Sort A to Z: the strongest first, the highest timeframe, then the count'),
  t('Filter examples:'),
  t('PWL - buy the dip on the week'),
  t('PMH,ATH - take profit candidates'),
  t('With 52W range % >70: dips of names in an uptrend'),
  CAVEAT(),
].join('\n');

const sourceLine = (p: Position): string => (p.candles ? t('closes to {date}, {source}', { date: siteDate(p.candles.asOf), source: RANGE_SOURCE()[p.candles.source] }) : '');
const partialLine = (p: Position): string => t('partial candle: the symbol was listed on {date}', { date: siteDate(p.candles?.since ?? '') });

/** the tooltip of a level cell: the level with its candle and source, or why it is "--" */
export function levelTitle(p: Position, tf: Timeframe, side: 'L' | 'H', l: Level): string {
  const prev = PREVIOUS()[tf];
  if (l.why === 'stale') return t('the feed ends {date}: its closing prices are late, so no level is shown', { date: siteDate(l.asOf ?? '') });
  if (l.why === 'empty') return t('{prev} has no daily close', { prev });
  if (l.why === 'young') return t('the symbol was not listed yet in {prev}', { prev });
  if (!l.candle) return t('no candles for this symbol yet');
  const dates = candleDates(tf, l.candle[0]);
  return [
    side === 'L' ? t('{level} - the low of {prev} ({dates}), its lowest daily close', { level: usd(l.level ?? undefined), prev, dates }) : t('{level} - the high of {prev} ({dates}), its highest daily close', { level: usd(l.level ?? undefined), prev, dates }),
    ...(l.partial ? [partialLine(p)] : []),
    sourceLine(p),
  ].join('\n');
}

/** "all-time high", or "10Y high" for a fund from Fidelity's 10 years of history */
const athName = (p: Position): string => (p.candles?.source === 'fidelity' ? t('10Y high') : t('all-time high'));

/** the tooltip of the ATH % cell */
export function athTitle(p: Position, l: Level): string {
  if (l.why === 'none') return t('no candles for this symbol yet');
  if (l.why === 'stale') return t('the feed ends {date}: its closing prices are late, so no level is shown', { date: siteDate(l.asOf ?? '') });
  if (l.why === 'young') return t('no daily close before this month yet');
  return [t('{level} - the {name} by daily closes, this month counted', { level: usd(l.level ?? undefined), name: athName(p) }), sourceLine(p)].join('\n');
}

/** the tooltip of one Sweep chip: what happened in words, the level, the candle's dates and its close */
export function sweepTitle(p: Position, s: Sweep): string {
  const tf: Timeframe = s.tf === 'ATH' ? 'M' : s.tf;
  const closed = CLOSED(tf, candleDates(tf, s.start));
  const v = { chip: s.chip, closed, before: BEFORE()[tf], level: usd(s.level), extreme: usd(s.extreme), close: usd(s.close) };
  const line = s.tf === 'ATH'
    ? t('{chip}: in {closed} the price went above the {name} before it ({level}) to {extreme} and closed back below it at {close}. Consider taking part of the profit', { ...v, name: athName(p) })
    : s.side === 'low'
      ? t('{chip}: in {closed} the price dipped under the low of {before} ({level}) to {extreme} and closed back above it at {close}. A buy-the-dip candidate', v)
      : t('{chip}: in {closed} the price went above the high of {before} ({level}) to {extreme} and closed back below it at {close}. Consider taking part of the profit', v);
  return [line, ...(s.partial ? [partialLine(p)] : []), sourceLine(p)].join('\n');
}
