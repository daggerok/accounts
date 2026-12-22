/// <reference lib="esnext" />
import { memo, useMemo } from 'react';
import { combine } from '../../shared/history';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import { pickTab } from '../app/alloc-tab';
import { positionsIn } from '../app/derive';
import { signedPct, usd } from '../app/format';
import { GROUPS, MAP_PERIODS, MAP_VIEWS, tiles, type Group, type MapPeriod, type MapView } from '../app/growth-map';
import { GROWTH_PERIODS, gainPct, coveredPeriods, flowsRead, growthIndex, noTxnsText, growthStart, indexChange, investedLine, pointsFrom, periodName, rebase, yearReturns, type GrowthPeriod } from '../app/growth';
import { lang, t } from '../app/i18n';
import { fidelityFlows } from '../app/pnl';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { BarRows } from './BarRows';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { GainLoss } from './GainLoss';
import { HoldingsMap } from './HoldingsMap';
import { LineChart } from './LineChart';
import { Pills } from './Pills';
import { TwoLines } from './TwoLines';
import { usePrefs, useStore } from './useStore';

// The Growth analytics page (owner 2026-12-21, after Snowball): Portfolio value (the balance against the money put in),
// Portfolio performance (the time-weighted growth), Dynamics of portfolio returns (a bar per calendar year) and Holdings
// performance (the map and the list). Everything comes from the daily balance history, the money in and out and the
// positions the app already has. Not built, because the app has no data for them: the S&P 500 benchmark and a date range
// of the lines, the period moves of each holding (7d to 5y), the Currencies group; sold holdings are not on the map
const mapPeriodName = (p: MapPeriod): string => (p === 'total' ? t('Total') : t('Today'));
const groupName = (g: Group): string => (g === 'holdings' ? t('Holdings') : g === 'sectors' ? t('Sectors') : t('Classes'));
const viewName = (v: MapView): string => (v === 'map' ? t('Map') : t('List'));

export const GrowthAnalytics = memo(function GrowthAnalytics({ ds, accounts, store }: { ds: Dataset; accounts: Account[]; store: TxnStore | null; today?: string }) {
  useStore(lang);
  const pr = usePrefs('allocTab');
  const save = (key: string) => (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [key]: v } }));
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  const rows = store?.rows ?? [];
  const points = useMemo(() => combine(ds.history, numbers), [ds.history, numbers]);
  const flows = useMemo(() => fidelityFlows(ds.history, numbers, rows), [ds.history, numbers, rows]);
  const invested = useMemo(() => investedLine(points, flows), [points, flows]);
  const index = useMemo(() => growthIndex(points, flows), [points, flows]);
  const years = useMemo(() => yearReturns(index), [index]);
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const first = points[0]?.date ?? '';
  const last = points[points.length - 1]?.date ?? '';
  const covered = useMemo(() => coveredPeriods(points), [points]);
  const pick = (key: string, items: readonly string[]) => pickTab(items, pr.allocTab[key]);
  const valuePeriod = pickTab(covered.length ? covered : GROWTH_PERIODS, pr.allocTab['growth-value-period']) as GrowthPeriod;
  const perfPeriod = pickTab(covered.length ? covered : GROWTH_PERIODS, pr.allocTab['growth-perf-period']) as GrowthPeriod;
  const mapPeriod = pick('growth-map-period', MAP_PERIODS) as MapPeriod;
  const group = pick('growth-map-group', GROUPS) as Group;
  const view = pick('growth-map-view', MAP_VIEWS) as MapView;
  const valueFrom = points.length ? growthStart(valuePeriod, last, first) : '';
  const perfFrom = points.length ? growthStart(perfPeriod, last, first) : '';
  const shownValue = useMemo(() => pointsFrom(points, valueFrom), [points, valueFrom]);
  const shownInvested = useMemo(() => pointsFrom(invested, valueFrom), [invested, valueFrom]);
  const perf = useMemo(() => rebase(pointsFrom(index, perfFrom)), [index, perfFrom]);
  const change = indexChange(perf);
  const gain = shownValue.length ? shownValue[shownValue.length - 1]!.value - shownInvested[shownInvested.length - 1]!.value : null;
  const mapTiles = useMemo(() => tiles(ps, group, mapPeriod), [ps, group, mapPeriod]);
  const noHistory = t('Needs the balance history: update the script (the button in the navbar), then open Fidelity once');
  // without the transactions the deposits would count as gain: the three history cards show no number
  const read = flowsRead(store, numbers);
  const missing = (has: boolean): string | null => (!has ? noHistory : read ? null : noTxnsText());
  const noReturns = missing(years.length > 0);
  const noValue = missing(shownValue.length > 1);
  const noPerf = missing(perf.length > 1);
  const top = years.reduce((m, y) => Math.max(m, Math.abs(y.pct)), 0) || 1;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-stretch gap-x-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-6 ${PAGE_END}`} data-growth-analytics>
      <div data-growth-col="left">
      <Card id="growth-returns" title={t('Dynamics of portfolio returns')} titleHint={t('The time-weighted return of each calendar year, from the first balance of the history; the first year and the year not over yet are partial')}>
        {noReturns === null ? (
          <BarRows name="growth-returns" rows={years.slice().reverse().map((y) => ({ key: y.year, label: y.year, note: y.partial ? t('Partial year') : undefined, text: <span className={y.pct < 0 ? 'loss' : 'gain'}>{signedPct(y.pct)}{y.partial ? ' *' : ''}</span>, pct: (Math.abs(y.pct) / top) * 100, negative: y.pct < 0 }))} />
        ) : <Empty text={noReturns} name="growth-returns" />}
      </Card>
      <Card id="growth-value" title={t('Portfolio value')} titleHint={t('The daily balance of the shown accounts against the money you put in (deposits minus withdrawals, the first balance counts as put in): the gap is the market result. There is no S&P 500 line: the app keeps no daily history of the index')}
        lead={covered.length ? <Pills items={covered} value={valuePeriod} label={t('Period')} labelOf={periodName} onChange={save('growth-value-period')} /> : undefined}>
        {noValue === null ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <DivStat name="value" label={t('Value')} value={usd(shownValue[shownValue.length - 1]!.value)} />
              <DivStat name="invested" label={t('Invested')} value={usd(shownInvested[shownInvested.length - 1]!.value)} />
              <DivStat name="result" label={t('Gain')} value={<GainLoss usd={gain} pct={gainPct(gain, shownInvested[shownInvested.length - 1]?.value)} />} />
            </div>
            <TwoLines main={shownValue} other={shownInvested} name="growth-value" />
            <div className="flex gap-4 text-xs text-muted"><span><span className="mr-1 inline-block h-0.5 w-4 align-middle" style={{ background: 'var(--brand)' }} />{t('Value')}</span><span><span className="mr-1 inline-block w-4 border-t-2 border-dashed align-middle" style={{ borderColor: 'var(--muted)' }} />{t('Invested')}</span></div>
          </div>
        ) : <Empty text={noValue} name="growth-value" />}
      </Card>
      <Card id="growth-performance" title={t('Portfolio performance')} titleHint={t('The growth of the portfolio over the period, time-weighted: the money put in or taken out is not counted as a result. No benchmark line: the app keeps no daily history of the S&P 500')}
        lead={covered.length ? <Pills items={covered} value={perfPeriod} label={t('Period')} labelOf={periodName} onChange={save('growth-perf-period')} /> : undefined}>
        {noPerf === null ? (
          <div className="flex flex-col gap-4">
            <DivStat name="performance" value={<span className={change !== null && change < 0 ? 'loss' : 'gain'}>{signedPct(change)}</span>} />
            <LineChart points={perf} up={(change ?? 0) >= 0} percent />
          </div>
        ) : <Empty text={noPerf} name="growth-performance" />}
      </Card>
      </div>
      {/* the map column is as tall as the left one: its slot and card grow, and the treemap fills the card (owner 2026-12-21: "heatmap must be drawn stretched to the bottom") */}
      <div className="flex flex-col [&>[data-card-slot]]:flex-1" data-growth-col="right">
      <Card id="growth-map" title={t('Holdings performance')} titleHint={t('A tile a holding or group: its size the current value, its colour the result against -15% to +15%. Total is the value over the cost basis, Today the change of the day. Cash is left out; a holding with no cost basis is grey')}
        lead={<Pills items={MAP_PERIODS} value={mapPeriod} label={t('Period')} labelOf={mapPeriodName} onChange={save('growth-map-period')} />}
        tools={<Pills items={MAP_VIEWS} value={view} label={t('Show')} labelOf={viewName} onChange={save('growth-map-view')} />}>
        <div className="flex flex-1 flex-col gap-4">
          <Pills items={GROUPS} value={group} label={t('Group by')} labelOf={groupName} onChange={save('growth-map-group')} />
          {mapTiles.length ? <HoldingsMap tiles={mapTiles} view={view} name="growth-map" /> : <Empty text={t('No positions to group')} name="growth-map" />}
        </div>
      </Card>
      </div>
    </div>
  );
});
