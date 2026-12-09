/// <reference lib="esnext" />
// The words of the price range columns 1W to 10Y: names, header hints and the cell tooltips, functions so a switch of
// the language takes effect (like DRIP_HINT() in ui/Drip.tsx). Every t() key is a plain literal (i18n.test.ts)
import type { Position } from '../../shared/model';
import { rangeStart, type RangeSource, type RangeWindow } from '../../shared/price-ranges';
import { windowOf } from '../app/ranges-view';
import { t } from '../app/i18n';
import { siteDate, usd } from '../app/format';

/** the column names: percents (owner 2026-12-07: "all our ranges also should be % based"), the 1Y window is 52W range % */
export const RANGE_LABEL = (): Record<RangeWindow, string> => ({
  '1W': t('1W range %'), '1M': t('1M range %'), '1Q': t('1Q range %'), '6M': t('6M range %'), '1Y': t('52W range %'),
  '2Y': t('2Y range %'), '3Y': t('3Y range %'), '5Y': t('5Y range %'), '10Y': t('10Y range %'),
});
const SPAN = (): Record<RangeWindow, string> => ({
  '1W': t('the last week'), '1M': t('the last month'), '1Q': t('the last quarter'), '6M': t('the last 6 months'), '1Y': t('the last year'),
  '2Y': t('the last 2 years'), '3Y': t('the last 3 years'), '5Y': t('the last 5 years'), '10Y': t('the last 10 years'),
});
const LENGTH = (): Record<RangeWindow, string> => ({
  '1W': t('a week'), '1M': t('a month'), '1Q': t('a quarter'), '6M': t('6 months'), '1Y': t('a year'),
  '2Y': t('2 years'), '3Y': t('3 years'), '5Y': t('5 years'), '10Y': t('10 years'),
});
const UNDER = (): Record<RangeWindow, string> => ({
  '1W': t('under a week'), '1M': t('under a month'), '1Q': t('under a quarter'), '6M': t('under 6 months'), '1Y': t('under a year'),
  '2Y': t('under 2 years'), '3Y': t('under 3 years'), '5Y': t('under 5 years'), '10Y': t('under 10 years'),
});
/** the words of a feed's source, in the cell tooltips of the ranges and the candles (ui/LevelHints.ts) */
export const RANGE_SOURCE = (): Record<RangeSource, string> => ({ stocks: t('Stocks app'), etfs: t('ETFs app'), fidelity: t("Fidelity's price history") });

/**
 * The header hint of a window's column, one thought a line, with filter examples (owner 2026-12-07: "having such example
 * is great for the addition info user will see on the column header tooltip", and how to find a discount). 1W adds the
 * new weekly low by closes: at 0% the last price is at or under every close of the window. Below the previous calendar
 * week's low needs that week's low, which no feed publishes yet
 */
export const RANGE_HINT = (w: RangeWindow): string => [
  t('{name}: where the last price sits between the lowest and highest daily close of {span}: 0% = at the lowest close, 100% = at the highest; -- with less than {length} of prices. The dollar low and high are in the cell tooltip', { name: RANGE_LABEL()[w], span: SPAN()[w], length: LENGTH()[w] }),
  ...(w === '1Y' ? [t("Fidelity's own 52W range, with the highs and lows inside a day, is in the columns list")] : []),
  t("From the price history of the Stocks and ETFs apps; funds they do not list come from Fidelity's price history"),
  ...(w === '1W' ? [t("The previous week's low and high, by daily closes, are the columns PWL % and PWH %")] : []),
  t('Filter examples:'),
  t('>50 - in the upper half of the range'),
  t('<=50 - at a discount: in the lower half of the range'),
  ...(w === '1W' ? [t('=0 - at or under every daily close of the last 7 days: a new 1-week low by closes')] : []),
].join('\n');

/** the tooltip of a cell: the range with its days and its source, or why it is empty */
export function rangeTitle(p: Position, w: RangeWindow): string {
  const r = p.ranges;
  // every feed of the symbol is more than a workday late (review FIN5): say where it ends instead of "no history"
  if (!r) return p.rangesEnd ? t('the feed ends {date}: its closing prices are late, so no range is shown', { date: siteDate(p.rangesEnd) }) : t('no price history for this symbol yet');
  const shown = windowOf(p, w);
  if (!shown) return `${t('prices since {date}', { date: siteDate(r.since) })}: ${UNDER()[w]}`;
  return t('{low} - {high}, closes {from} to {to}, {source}', { low: usd(shown.low), high: usd(shown.high), from: siteDate(rangeStart(r.asOf, w)), to: siteDate(r.asOf), source: RANGE_SOURCE()[r.source] });
}
