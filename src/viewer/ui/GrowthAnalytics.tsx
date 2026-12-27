/// <reference lib="esnext" />
import { useMemo } from 'react';
import { combine } from '../../shared/history';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import { pickTab } from '../app/alloc-tab';
import { closes, realized } from '../app/data';
import { positionsIn } from '../app/derive';
import { signedPct, usd } from '../app/format';
import { GROUPS, MAP_VIEWS, asMapPeriod, periodGaps, tiles, type Group, type MapView, type Tile } from '../app/growth-map';
import { benchmarkLine, gainPct, flowsRead, growthIndex, noTxnsText, indexChange, investedLine, lineRange, pointsIn, rebase, yearReturns, type LinePeriod } from '../app/growth';
import { lang, t } from '../app/i18n';
import { mergePositions } from '../app/merge';
import { coveredPills, shownPill, trPeriodOf, type PillPeriod } from '../app/pill-periods';
import { fidelityFlows } from '../app/pnl';
import { prefs, setPrefs } from '../app/prefs';
import { candleToday } from '../app/price-candles';
import { soldHoldings } from '../app/sold-holdings';
import { trCloseOn, trIndex, trSeries, trSymbol, withTr } from '../app/total-return';
import { trOffOf } from '../app/tr-check';
import { animate } from './animate';
import { BarRows } from './BarRows';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { GainLoss } from './GainLoss';
import { HoldingsMap } from './HoldingsMap';
import { LineChart } from './LineChart';
import { LineDates } from './LineDates';
import { LineLegend } from './LineLegend';
import { PeriodPills } from './PeriodPills';
import { Pills } from './Pills';
import { ReturnRow } from './ReturnRow';
import { SoldHoldings } from './SoldHoldings';
import { Switch } from './Switch';
import { trTitle } from './TrHints';
import { TwoLines } from './TwoLines';
import { useCloseOf } from './useCloseOf';
import { usePrefs, useStore } from './useStore';
import { memoWords, useMemoWords } from './memoWords';

// The Growth analytics page (owner 2026-12-21, after Snowball): Value (the balance against the money put in),
// Portfolio performance (the time-weighted growth), Dynamics of portfolio returns (a bar per calendar year) and Holdings
// performance (the map and the list). Everything comes from the daily balance history, the money in and out, the positions,
// the stored daily closes (SPY for the S&P 500 line) and the closed positions the app already has. What they do not cover
// is said on the card and has no number (owner 2026-12-22: "what is not in the data is not invented")
const INDEX = 'SPY';
const groupName = (g: Group): string => (g === 'holdings' ? t('Holdings') : g === 'sectors' ? t('Sectors') : g === 'classes' ? t('Classes') : t('Currencies'));
const viewName = (v: MapView): string => (v === 'map' ? t('Map') : t('List'));

export const GrowthAnalytics = memoWords(function GrowthAnalytics({ ds, accounts, store }: { ds: Dataset; accounts: Account[]; store: TxnStore | null }) {
  useStore(lang);
  const pr = usePrefs('allocTab');
  const stored = useStore(closes);
  const sales = useStore(realized);
  const today = candleToday();
  const save = (key: string) => (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [key]: v } }));
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  const rows = store?.rows ?? [];
  const points = useMemo(() => combine(ds.history, numbers), [ds.history, numbers]);
  const closeOf = useCloseOf(rows);
  const flows = useMemo(() => fidelityFlows(ds.history, numbers, rows, closeOf), [ds.history, numbers, rows, closeOf]);
  const invested = useMemo(() => investedLine(points, flows), [points, flows]);
  const index = useMemo(() => growthIndex(points, flows), [points, flows]);
  const years = useMemo(() => yearReturns(index), [index]);
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const first = points[0]?.date ?? '';
  const last = points[points.length - 1]?.date ?? '';
  const covered = useMemo(() => coveredPills(points), [points]);
  const pick = (key: string, items: readonly string[]) => pickTab(items, pr.allocTab[key]);
  // the period or the typed dates of a line card: its saved choices, the days drawn and its controls on the title's line
  const lineOf = (id: 'growth-value' | 'growth-perf') => {
    const saved = pr.allocTab[`${id}-period`];
    const period: LinePeriod = saved === 'custom' ? 'custom' : shownPill(covered, saved, '1m');
    const range = lineRange(period, points, pr.allocTab[`${id}-from`], pr.allocTab[`${id}-to`]);
    const onRange = (from: string, to: string) => setPrefs({ allocTab: { ...prefs.get().allocTab, [`${id}-period`]: 'custom', [`${id}-from`]: from, [`${id}-to`]: to } });
    return {
      range,
      lead: covered.length ? (
        <>
          <PeriodPills history items={covered} value={period as PillPeriod} onChange={save(`${id}-period`)} />
          <LineDates name={id} on={period === 'custom'} shown={range} within={{ from: first, to: last }} onRange={onRange} />
        </>
      ) : undefined,
    };
  };
  const value = lineOf('growth-value');
  const growth = lineOf('growth-perf');
  const mapPeriod = asMapPeriod(pr.allocTab['growth-map-period']);
  const group = pick('growth-map-group', GROUPS) as Group;
  const view = pick('growth-map-view', MAP_VIEWS) as MapView;
  const soldOn = pr.allocTab['growth-map-sold'] === 'on';
  const shownValue = useMemo(() => pointsIn(points, value.range), [points, value.range.from, value.range.to]);
  const shownInvested = useMemo(() => pointsIn(invested, value.range), [invested, value.range.from, value.range.to]);
  const perf = useMemo(() => rebase(pointsIn(index, growth.range)), [index, growth.range.from, growth.range.to]);
  const spx = useMemo(() => benchmarkLine(trSeries(stored, INDEX), perf), [stored, perf]);
  const change = indexChange(perf);
  const gain = shownValue.length ? shownValue[shownValue.length - 1]!.value - shownInvested[shownInvested.length - 1]!.value : null;
  // a period from 2D on: the total return of each ticker over the shown accounts, as the merged TR columns of Positions
  const tr = trPeriodOf(mapPeriod);
  const txnIndex = useMemo(() => trIndex(rows), [store]);
  const closeAt = useMemo(() => trCloseOn(stored, txnIndex), [stored, txnIndex]);
  const mapPs = useMemo(() => (tr ? withTr(mergePositions(ps, accounts), txnIndex, () => new Set(numbers), [tr], today, closeAt) : ps), [tr, ps, accounts, numbers, txnIndex, today, closeAt]);
  const off = useMemo(() => (tr ? trOffOf(ds, accounts, rows, txnIndex, closeAt, today).size : 0), [tr, ds, accounts, store, txnIndex, closeAt, today]);
  const mapTiles = useMemo(() => tiles(mapPs, group, mapPeriod), [mapPs, group, mapPeriod]);
  const gaps = useMemo(() => periodGaps(mapPs, mapPeriod), [mapPs, mapPeriod]);
  const noteOf = useMemoWords(() => {
    if (!tr || group !== 'holdings') return undefined;
    const of = new Map(mapPs.map((p) => [p.symbol, p]));
    return (x: Tile): string => { const p = of.get(x.key); return p ? trTitle(p, tr) : ''; };
  }, [tr, group, mapPs]);
  const sold = useMemo(() => (soldOn ? soldHoldings(sales, accounts, ps.filter((p) => p.kind === 'position').map((p) => trSymbol(p.symbol)), mapPeriod, today, closeAt.index) : null), [soldOn, sales, accounts, ps, mapPeriod, today, closeAt]);
  const noHistory = t('Needs the balance history: update the script (the button in the navbar), then open Fidelity once');
  // without the transactions the deposits would count as gain: the three history cards show no number
  const read = flowsRead(store, numbers);
  const missing = (has: boolean): string | null => (!has ? noHistory : read ? null : noTxnsText());
  const noReturns = missing(years.length > 0);
  const line = (has: boolean): string | null => missing(points.length > 1) ?? (has ? null : t('Fewer than two balances between these dates'));
  const noValue = line(shownValue.length > 1);
  const noPerf = line(perf.length > 1);
  const top = years.reduce((m, y) => Math.max(m, Math.abs(y.pct)), 0) || 1;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-stretch gap-x-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-6 ${PAGE_END}`} data-growth-analytics>
      <div data-growth-col="left">
      <Card id="growth-returns" title={t('Returns dynamics')} titleHint={t('The time-weighted return of each calendar year, from the first balance of the history; the first year and the year not over yet are partial')}>
        {noReturns === null ? (
          <BarRows name="growth-returns" rows={years.slice().reverse().map((y) => ({ key: y.year, label: y.year, note: y.partial ? t('Partial year') : undefined, text: <span className={y.pct < 0 ? 'loss' : 'gain'}>{signedPct(y.pct)}{y.partial ? ' *' : ''}</span>, pct: (Math.abs(y.pct) / top) * 100, negative: y.pct < 0 }))} />
        ) : <Empty text={noReturns} name="growth-returns" />}
      </Card>
      <Card id="growth-value" title={t('Value')} titleHint={t('The daily balance of the shown accounts against the money you put in (deposits minus withdrawals, the first balance counts as put in): the gap is the market result. The pills pick the period, Dates the first and the last day. Gain is the value less all the money put in up to the last day shown, not only what was put in inside the period')}
        lead={value.lead}>
        {noValue === null ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <DivStat name="value" label={t('Value')} value={usd(shownValue[shownValue.length - 1]!.value)} />
              <DivStat name="invested" label={t('Invested')} value={usd(shownInvested[shownInvested.length - 1]!.value)} />
              <DivStat name="result" label={t('Gain')} className="min-w-0 sm:text-right" value={<GainLoss usd={gain} pct={gainPct(gain, shownInvested[shownInvested.length - 1]?.value)} />} />
            </div>
            <TwoLines main={shownValue} other={shownInvested} name="growth-value" />
            <LineLegend main={t('Value')} other={t('Invested')} />
          </div>
        ) : <Empty text={noValue} name="growth-value" />}
      </Card>
      <Card id="growth-performance" title={t('Performance')} titleHint={t('The growth of the portfolio over the period, time-weighted: the money put in or taken out is not counted as a result. It starts at the last balance on or before the first day (YTD: December 31), as on Summary. The dashed S&P 500 line is the price change of SPY from its daily closes, from the same first day: no dividends in it, while your own growth includes yours, so the comparison is a little in your favour. It is drawn only when the app stores the closes of SPY for every day shown. The pills pick the period, Dates the first and the last day')}
        lead={growth.lead}>
        {noPerf === null ? (
          <div className="flex flex-col gap-4">
            <ReturnRow name="performance" label={t('Portfolio')} value={change ?? 0} indexName="performance-spx" indexLabel={t('S&P 500 (SPY price)')} index={spx && indexChange(spx)} diffName="performance-diff" />
            <LineChart points={perf} up={(change ?? 0) >= 0} percent other={spx ? { name: 'S&P 500', points: spx } : undefined} />
            {spx ? <LineLegend main={t('Portfolio')} other={t('S&P 500 (SPY price)')} color={(change ?? 0) >= 0 ? 'var(--gain)' : 'var(--loss)'} />
              : <Empty text={t('No S&P 500 series: the app stores no closes of SPY for this period, so there is no comparison')} name="growth-spx" />}
          </div>
        ) : <Empty text={noPerf} name="growth-performance" />}
      </Card>
      </div>
      {/* the map column is as tall as the left one: its slot and card grow, and the treemap fills the card (owner 2026-12-21: "heatmap must be drawn stretched to the bottom") */}
      <div className="flex flex-col [&>[data-card-slot]]:flex-1" data-growth-col="right">
      <Card id="growth-map" title={t('Holdings performance')} titleHint={t('A tile a holding or group: its size the current value, its colour the result against -15% to +15%. Today is the change of the day. 2D to All are your own total return over the period, as the TR columns of Positions: the value now against the value at the close before the period, your buys, sales and dividends since then counted, a holding bought later from its first buy; All counts every holding from there. 2D and 3D are trading days, today among them; weeks, months and years go by the calendar: 1W is 5D, 1M about 4W, 3M is 1Q, 6M is 2Q, 9M is 3Q. Currencies group by the currency Fidelity prices the security in, not the currencies of the companies in a fund. Cash is left out; a holding without the number is grey')}
        lead={<PeriodPills value={mapPeriod} onChange={save('growth-map-period')} />}
        tools={<Pills items={MAP_VIEWS} value={view} label={t('Show')} labelOf={viewName} onChange={save('growth-map-view')} />}>
        <div className="flex flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Pills items={GROUPS} value={group} label={t('Group by')} labelOf={groupName} onChange={save('growth-map-group')} />
            <span className="ml-auto" title={t('Lists the securities you sold in full within the period under the map: the gain of the sold lots from the buy to the sale, from Fidelity\'s closed positions, without dividends')}>
              <Switch checked={soldOn} onChange={(on) => save('growth-map-sold')(on ? 'on' : 'off')} className="text-xs" trackClassName={soldOn ? 'text-brand' : ''}>{t('Display sold')}</Switch>
            </span>
          </div>
          {mapTiles.length ? <HoldingsMap tiles={mapTiles} view={view} name="growth-map" noteOf={noteOf} /> : <Empty text={t('No positions to group')} name="growth-map" />}
          {mapTiles.length > 0 && (gaps.missing.length > 0 || gaps.young > 0 || off > 0) && (
            <div className="text-xs text-muted" data-map-gaps>
              {gaps.missing.length > 0 && <div data-map-missing title={gaps.missing.join(', ')}>{t('No number for {n} of {m} holdings in this period: grey, and not in the result of a group', { n: gaps.missing.length, m: gaps.of })}</div>}
              {gaps.young > 0 && <div data-map-young>{t('Bought inside the period, counted from the first buy: {n} of {m}', { n: gaps.young, m: gaps.of })}</div>}
              {off > 0 && <div data-map-off>{t('≈ The transactions of {n} of the shown accounts do not add up to Fidelity\'s own result: the numbers of this period may be off', { n: off })}</div>}
            </div>
          )}
          {sold && <SoldHoldings view={sold} read={!!sales} />}
        </div>
      </Card>
      </div>
    </div>
  );
});
