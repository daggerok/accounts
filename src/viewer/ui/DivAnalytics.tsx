/// <reference lib="esnext" />
import { Fragment, useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import { earliestDay } from '../app/activity';
import { pickTab } from '../app/alloc-tab';
import { positionsIn } from '../app/derive';
import { cardOrder, holdingsOfKind, type CardId } from '../app/div-layout';
import { asPair } from '../app/pair';
import { PERIODS, METRICS, comparisons, futureByMonth, growthBySymbol, holdings, incomeShares, monthSeries, paidByMonth, paidBySymbol, paidTotal, periodStart, rankBy, yieldFigures, type Metric, type Period } from '../app/div-analytics';
import { pct, signedPct, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { hashOf } from '../app/route';
import { dividendHistory } from '../app/data';
import { animate } from './animate';
import { BarRows } from './BarRows';
import { Card } from './Card';
import { CardRow, PAGE_END } from './CardRow';
import { DivStat } from './DivStat';
import { DividendQuality } from './DividendQuality';
import { Empty } from './Empty';
import { HoldingsDonut } from './HoldingsDonut';
import { MonthBars } from './MonthBars';
import { Pills } from './Pills';
import { KindFilter } from './KindFilter';
import { usePrefs, useStore } from './useStore';
import { memoWords } from './memoWords';

// The Dividends analytics page (owner 2026-12-21, after Snowball): yield, dividends of the year and the month, the yield
// or the income of each holding, where the passive income comes from, how fast each holding's payments grew, the payments
// of the next 12 months and what was received. Everything comes from the positions and the transactions history the app
// already has (app/div-analytics.ts); the Dividend rating of Snowball has no data here and is left out
const metricName = (m: Metric): string => (m === 'yield' ? t('Yield') : m === 'onCost' ? t('Yield on cost') : t('Annual income'));
const periodName = (p: Period): string => (p === 'ytd' ? t('YTD') : p === '1y' ? t('1Y') : t('All'));
const NEEDS_TXNS = (): string => t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once');
const SHOWS = ['monthly', 'holding'] as const;
type Show = (typeof SHOWS)[number];
/** the most bars that still read on a phone; a longer period says that its bars are the last ones */
const MAX_BARS = 36;
const showName = (s: Show): string => (s === 'monthly' ? t('Monthly') : t('By holding'));

export const DivAnalytics = memoWords(function DivAnalytics({ ds, accounts, store, today }: { ds: Dataset; accounts: Account[]; store: TxnStore | null; today: string }) {
  useStore(lang);
  const pr = usePrefs('allocTab');
  const pick = (key: string, items: readonly string[]) => pickTab(items, pr.allocTab[key]);
  const save = (key: string) => (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [key]: v } }));
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const numbers = useMemo(() => new Set(accounts.map((a) => a.number)), [accounts]);
  const rows = store?.rows ?? [];
  const earliest = useMemo(() => earliestDay(rows, numbers), [rows, numbers]);
  const figures = useMemo(() => yieldFigures(ps), [ps]);
  const hs = useMemo(() => holdings(ps), [ps]);
  const kind = asPair(pr.allocTab['divan-kind'], 'fund', 'stock');
  const shares = useMemo(() => incomeShares(holdingsOfKind(hs, kind)), [hs, kind]);
  const history = useStore(dividendHistory);
  const future = useMemo(() => futureByMonth(ps, today, history?.symbols), [ps, today, history]);
  const cmp = useMemo(() => comparisons(rows, numbers, today, earliest), [rows, numbers, today, earliest]);
  const growth = useMemo(() => growthBySymbol(rows, numbers, today, earliest), [rows, numbers, today, earliest]);
  const metric = pick('divan-metric', METRICS) as Metric;
  const ranked = useMemo(() => rankBy(hs, metric), [hs, metric]);
  const period = pick('divan-period', PERIODS) as Period;
  const show = pick('divan-show', SHOWS) as Show;
  const from = periodStart(period, today, earliest);
  const received = useMemo(() => paidTotal(rows, numbers, from, today), [rows, numbers, from, today]);
  const months = useMemo(() => monthSeries(paidByMonth(rows, numbers, from, today), from, today), [rows, numbers, from, today]);
  const byHolding = useMemo(() => paidBySymbol(rows, numbers, from, today), [rows, numbers, from, today]);
  const top = (xs: number[]) => xs.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const none = t('No dividend-paying positions');
  const hasGrowth = !!store && growth.length > 0;
  const drawn: Record<CardId, React.ReactNode> = {
    'divan-yield': (
      <Card id="divan-yield" titleHint={t("What the holdings pay a year: the yield on today's value, the yield on what you invested and the annual income, by Fidelity's estimate")} title={t('Yield')}>
        {figures.income > 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <DivStat name="yield" label={t('Yield')} value={pct(figures.yield)} sub={t('Annual income over the value')} />
            <DivStat name="on-cost" label={t('Yield on cost')} value={pct(figures.onCost)} sub={t('Annual income over what you invested')} />
            <DivStat name="income" label={t('Annual income')} value={usd(figures.income)} sub={t("Fidelity's estimate")} />
          </div>
        ) : <Empty text={none} name="divan-yield" />}
      </Card>
    ),
    'divan-dividends': (
      <Card id="divan-dividends" titleHint={t('Dividends received this year and this month so far, each against the same span a year or a month earlier, with the change in percent')} title={t('Dividends')}>
        {store ? (
          <div className="grid grid-cols-2 gap-4">
            <DivStat name="year" label={t('This year')} value={usd(cmp.year.usd)} change={cmp.year.change} sub={`${t('Same span last year')}: ${usd(cmp.year.before)}`} />
            <DivStat name="month" label={t('This month')} value={usd(cmp.month.usd)} change={cmp.month.change} sub={`${t('Same span last month')}: ${usd(cmp.month.before)}`} />
          </div>
        ) : <Empty text={NEEDS_TXNS()} name="divan-dividends" />}
      </Card>
    ),
    'divan-quality': (
      <div className="lg:col-span-2 flex flex-col" key="quality-span">
        <DividendQuality positions={ds.positions} holdings={hs} />
      </div>
    ),
    'divan-holdings': (
      <Card id="divan-holdings" titleHint={t('A bar per ticker: pick yield, yield on cost or annual income to see which holdings pay the most')} title={t('Yield by holding')} lead={<Pills items={METRICS} value={metric} label={t('Show')} labelOf={metricName} onChange={save('divan-metric')} />}>
        {ranked.length ? <BarRows name="divan-holdings" rows={ranked.map((h) => ({ key: h.symbol, label: h.symbol, symbol: h.symbol, note: h.description, text: metric === 'income' ? usd(h.of) : pct(h.of), pct: (h.of / (ranked[0]!.of || 1)) * 100 }))} /> : <Empty text={none} name="divan-holdings" />}
      </Card>
    ),
    'divan-diversification': (
      <Card id="divan-diversification" ownHeight titleHint={t('The share of each ticker in your annual dividend income: a big slice means the income depends on it. Funds and Stocks choose what is counted')} title={t('Passive income diversification')} lead={<KindFilter value={kind} label={t('Show')} onChange={save('divan-kind')} />}>
        {shares.length ? <HoldingsDonut slices={shares.map((s) => ({ ...s, symbol: s.name }))} /> : <Empty text={none} name="divan-diversification" />}
      </Card>
    ),
    'divan-growth': (
      <div className="lg:col-span-2 flex flex-col" key="growth-span">
      <Card id="divan-growth" titleHint={t('The yearly growth of the dividends received from each ticker over whole calendar years of the history; shares you bought raise it too')} title={t('Average annual growth')}>
        <BarRows name="divan-growth" rows={growth.map((g) => ({ key: g.symbol, label: g.symbol, symbol: g.symbol, note: `${g.from} - ${g.to}`, text: signedPct(g.growth), pct: (Math.abs(g.growth) / (top(growth.map((x) => x.growth)) || 1)) * 100, negative: g.growth < 0 }))} />
      </Card>
      </div>
    ),
    'divan-future': (
      <Card id="divan-future" titleHint={t('The next 12 months of dividends by month: each pay date stepped by its frequency, the dividend per share times the shares held now. An estimate')} title={t('Future payments')}>
        {future.total > 0 ? (
          <div className="flex flex-col gap-4">
            <DivStat name="future" label={t('Next 12 months')} value={usd(future.total)} sub={t('Each pay date stepped by its frequency, the dividend per share times the shares held now: an estimate')} />
            <MonthBars name="divan-future" bars={future.months} />
            <a className="self-start text-sm underline decoration-dotted underline-offset-2 hover:decoration-solid" href={hashOf({ kind: 'page', page: 'calendar', scope: null })} data-divan-calendar-link>{t('Open the Dividend calendar')}</a>
          </div>
        ) : <Empty text={t('No upcoming payments known: Fidelity gives a pay date and a frequency for the securities that pay')} name="divan-future" />}
      </Card>
    ),
    'divan-received': (
      <Card id="divan-received" titleHint={t('Dividends actually paid in the chosen period: the total, then by month or by holding')} title={t('Dividends received')}
        lead={<Pills items={PERIODS} value={period} label={t('Period')} labelOf={periodName} onChange={save('divan-period')} />}
        tools={<Pills items={SHOWS} value={show} label={t('Show')} labelOf={showName} onChange={save('divan-show')} />}>
        {!store ? <Empty text={NEEDS_TXNS()} name="divan-received" /> : (
          <div className="flex flex-col gap-4">
            <DivStat name="received" value={usd(received)} />
            {show === 'monthly' ? (
              <>
                {months.length > MAX_BARS && <p className="text-sm text-muted" data-received-note>{t('The bars are the last {n} months, the total is for the whole period', { n: MAX_BARS })}</p>}
                <MonthBars name="divan-received" bars={months.slice(-MAX_BARS)} />
              </>
            ) : byHolding.length ? (
              <BarRows name="divan-received" rows={byHolding.map((h) => ({ key: h.symbol, label: h.symbol, symbol: h.symbol, text: <>{usd(h.usd)} <span className="text-muted">{pct(h.pct)}</span></>, pct: h.pct }))} />
            ) : <Empty text={t('No dividends received in this period')} name="divan-received" />}
          </div>
        )}
      </Card>
    ),
  };
  return (
    <CardRow cols="lg:grid-cols-2" page="div-analytics" className={PAGE_END}>
      {cardOrder(hasGrowth).map((id) => <Fragment key={id}>{drawn[id]}</Fragment>)}
    </CardRow>
  );
});
