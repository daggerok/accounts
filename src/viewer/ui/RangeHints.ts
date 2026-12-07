/// <reference lib="esnext" />
// The words of the price range columns 1W to 10Y: names, header hints and the cell tooltips, functions so a switch of
// the language takes effect (like DRIP_HINT() in ui/Drip.tsx). Every t() key is a plain literal (i18n.test.ts)
import type { Position } from '../../shared/model';
import { rangeStart, type RangeSource, type RangeWindow } from '../../shared/price-ranges';
import { windowOf } from '../app/derive';
import { t } from '../app/i18n';
import { siteDate, usd } from './format';

/** the column names */
export const RANGE_LABEL = (): Record<RangeWindow, string> => ({
  '1W': t('1W range'), '1M': t('1M range'), '1Q': t('1Q range'), '6M': t('6M range'), '1Y': t('1Y range'),
  '2Y': t('2Y range'), '3Y': t('3Y range'), '5Y': t('5Y range'), '10Y': t('10Y range'),
});
const SPAN = (): Record<RangeWindow, string> => ({
  '1W': t('the last week'), '1M': t('the last month'), '1Q': t('the last quarter'), '6M': t('the last 6 months'), '1Y': t('the last year'),
  '2Y': t('the last 2 years'), '3Y': t('the last 3 years'), '5Y': t('the last 5 years'), '10Y': t('the last 10 years'),
});
const UNDER = (): Record<RangeWindow, string> => ({
  '1W': t('under a week'), '1M': t('under a month'), '1Q': t('under a quarter'), '6M': t('under 6 months'), '1Y': t('under a year'),
  '2Y': t('under 2 years'), '3Y': t('under 3 years'), '5Y': t('under 5 years'), '10Y': t('under 10 years'),
});
const SOURCE = (): Record<RangeSource, string> => ({ stocks: t('Stocks app'), etfs: t('ETFs app'), fidelity: t("Fidelity's price history") });

/** the header hint of a window's column */
export const RANGE_HINT = (w: RangeWindow): string => {
  const text = t('{name}: the lowest and highest daily close of {span}, the diamond is the last price. From the price history of the Stocks and ETFs apps; funds they do not list come from Fidelity\'s price history', { name: RANGE_LABEL()[w], span: SPAN()[w] });
  return w === '1Y' ? `${text}. ${t('Nearly the 52W range. That one is Fidelity\'s own and counts the highs and lows inside a day; this one counts daily closes, so its ends can sit a little inside')}` : text;
};

/** the header hint of 52W range % (app/derive.ts ownRange52Pct) */
export const RANGE52_PCT_HINT = (): string => t("52W range %: where the last price sits in its own 1-year range of daily closes, 0% = at the lowest close, 100% = at the highest; -- with less than a year of prices. From the price history of the Stocks and ETFs apps; funds they do not list come from Fidelity's price history. Fidelity's own 52W range, with the highs and lows inside a day, is in the columns list");

/** the tooltip of a cell: the range with its days and its source, or why it is empty */
export function rangeTitle(p: Position, w: RangeWindow): string {
  const r = p.ranges;
  if (!r) return t('no price history for this symbol yet');
  const shown = windowOf(p, w);
  if (!shown) return `${t('prices since {date}', { date: siteDate(r.since) })}: ${UNDER()[w]}`;
  return t('{low} - {high}, closes {from} to {to}, {source}', { low: usd(shown.low), high: usd(shown.high), from: siteDate(rangeStart(r.asOf, w)), to: siteDate(r.asOf), source: SOURCE()[r.source] });
}
