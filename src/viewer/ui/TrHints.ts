/// <reference lib="esnext" />
// The words of the TR columns (plan personal-perf-columns section 7.4): the names, the header hints and the cell
// tooltips, functions so a switch of the language takes effect (like RANGE_HINT() in ui/RangeHints.ts). Every t() key is
// a plain literal (i18n.test.ts)
import type { Position } from '../../shared/model';
import { periodLabel } from '../../shared/history';
import type { TrPeriod } from '../app/total-return';
import { t } from '../app/i18n';
import { qty, signedPct, signedUsd, siteDate, usd } from '../app/format';

/** the column name: Summary's chip text of the period plus the suffix (as the chip of the balance chart, ui/BalanceChart.tsx) */
export const trLabel = (period: TrPeriod, unit: 'pct' | 'usd'): string => `${period === 'All' ? t('All') : periodLabel(period)} TR ${unit === 'pct' ? '%' : '$'}`;

/** the full name for the columns window, the picker and the Guide: the same words spelled out ("All total return %") */
export const trFullLabel = (period: TrPeriod, unit: 'pct' | 'usd'): string => t('{period} total return {unit}', { period: period === 'All' ? t('All') : periodLabel(period), unit: unit === 'pct' ? '%' : '$' });

/** the span of a period in the words of its hint (plan personal-perf-columns section 9), every t() key a plain literal */
const TR_SPAN = (): Record<Exclude<TrPeriod, 'All'>, string> => ({
  WTD: t('since this week began (Monday)'),
  '1W': t('over the last 7 days'),
  MTD: t('since this month began'),
  '1M': t('over the last month'),
  QTD: t('since this quarter began'),
  '1Q': t('over the last 3 months'),
  '6MTD': t('since the previous quarter began (this quarter so far and the one before it)'),
  '6M': t('over the last 6 months'),
  '9MTD': t('since the quarter two back began (this quarter so far and the two before it)'),
  '3Q': t('over the last 9 months'),
  YTD: t('since this year began'),
  '1Y': t('over the last year'),
  '2Y': t('over the last 2 years'),
  '3Y': t('over the last 3 years'),
  '5Y': t('over the last 5 years'),
  '10Y': t('over the last 10 years'),
});

/** the header hint: what the number is, in plain words; a period other than All says its span and where it starts */
export const TR_HINT = (period: TrPeriod, unit: 'pct' | 'usd'): string => (period !== 'All' ? trPeriodHint(period, unit) : unit === 'usd'
  ? t("{name}: your own total return in this ticker since the first buy of the shares you still hold, in dollars: what they are worth now, minus what you paid for buys, plus what sales brought and the dividends you got, fees taken off. A reinvested dividend counts once: as a dividend and as a buy. Sold out and bought again starts at the new buy. Shares that came from a merger keep the buys and dividends of the shares they replaced when your transactions hold them; a stock split changes nothing: shares moved in or out before it are priced at the split-adjusted close. Facts from your transactions, no forecast. Fidelity's Total $ has no sales already made and no dividends; in retirement accounts a reinvested dividend is in it as growth", { name: trFullLabel(period, unit) })
  : t('{name}: the same result as a percent of your own money at work in the ticker: each buy counts for the part of the time it was in, each sale takes its money out the same way (Modified Dietz); dividends are a result, also when reinvested. Not annualized. No percent when almost all the money left early: then only the dollars tell', { name: trFullLabel(period, unit) }));

function trPeriodHint(period: Exclude<TrPeriod, 'All'>, unit: 'pct' | 'usd'): string {
  const name = trFullLabel(period, unit);
  const span = TR_SPAN()[period];
  return unit === 'usd'
    ? t('{name}: your own total return in this ticker {span}, in dollars: what the shares are worth now, minus what they were worth at the start, minus your buys since, plus your sales and the dividends you got since, fees taken off. When you bought the ticker later than that, it counts from the first buy of the shares you still hold, so a longer period then shows the same number as All TR. The start price is the close of the last trading day on or before the start day. Facts from your transactions and daily closing prices, no forecast', { name, span })
    : t('{name}: the same result {span} as a percent of your own money at work in the ticker: its value at the start plus each buy for the part of the period it was in, minus each sale the same way (Modified Dietz); dividends are a result, also when reinvested. Counts from the first buy when you hold the ticker for less than the period. Not annualized', { name, span });
}

/** the cell tooltip: the start day, the dollars and the base of a number, else why there is none */
export function trTitle(p: Position, period: TrPeriod): string {
  const c = p.tr?.[period];
  if (!c) return '';
  const date = siteDate(c.day);
  switch (c.why) {
    case 'ok': {
      const x = c.parts ?? {};
      const m = c.merger;
      const mDate = siteDate(m?.day);
      const old = m ? m.old || (m.cusip ? `CUSIP ${m.cusip}` : '?') : '';
      // a period that starts before the holding (clamped) counts from its first buy; else from the close of the base day
      const held = c.clamped ? undefined : c.held;
      const terms = { value: usd(x.value), start: usd(x.start), bought: usd(x.bought), sold: usd(x.sold), income: signedUsd(x.income), reinvested: usd(x.reinvested), sign: (x.moved ?? 0) < 0 ? '−' : '+', moved: usd(Math.abs(x.moved ?? 0)), usd: signedUsd(c.usd) };
      return [
        held
          ? t('since the close of {date}: {shares} shares at {close} = {start}', { date: siteDate(c.from ?? undefined), shares: qty(held.shares), close: usd(held.close), start: usd(x.start) })
          : m && !m.carried && c.from === m.day
            ? t('since {date}, the day the shares came from a merger', { date: mDate })
            : t('since {date}, the first buy of this holding', { date: siteDate(c.from ?? undefined) }),
        held
          ? x.moved
            ? t('worth now {value} − worth then {start} − bought {bought} + sold {sold} + dividends and other payments {income} − reinvested {reinvested} {sign} shares moved in or out at their price {moved} = {usd}', terms)
            : t('worth now {value} − worth then {start} − bought {bought} + sold {sold} + dividends and other payments {income} − reinvested {reinvested} = {usd}', terms)
          : x.moved
            ? t('worth now {value} − bought {bought} + sold {sold} + dividends and other payments {income} − reinvested {reinvested} {sign} shares moved in or out at their price {moved} = {usd}', terms)
            : t('worth now {value} − bought {bought} + sold {sold} + dividends and other payments {income} − reinvested {reinvested} = {usd}', terms),
        ...(c.pct === null ? [] : [t('over {base} of your money at work = {pct}', { base: usd(c.base), pct: signedPct(c.pct) })]),
        ...(!m ? [] : m.carried
          ? [t('includes the earlier shares ({old}) exchanged in the merger on {date}: their buys, their dividends and the cash paid at the merger', { old, date: mDate })]
          : [t('the shares came from a merger on {date}: counted from that day at its closing price, what the earlier shares ({old}) made before it is not in this number', { old, date: mDate })]),
      ].join('\n');
    }
    case 'noRows': return t('no transactions of this ticker were read');
    case 'qty': return t('the transactions do not add up to the shares held: the next transactions read usually fixes it');
    case 'uncovered': return t('bought before the transactions history begins');
    case 'corporate': return t('a split or another corporate action on {date}: no number until its kind is known', { date });
    case 'merger': return t('shares came from a merger on {date}, and the buys of the earlier shares are not all in your transactions: the count will start that day, once its closing price is read', { date });
    case 'mergerPeriod': return t('a merger on {date} inside this period: the earlier shares have no start price', { date });
    case 'inkind': return t('shares moved in or out on {date} with no price', { date });
    case 'noValue': return t('no current value');
    case 'noClose': return t('no closing price for {date}', { date });
    case 'untrusted': return t("this ticker's daily closes do not match your buy prices (adjusted for dividends, or not yet for a split): no start price for {date}", { date });
    default: return '';
  }
}
