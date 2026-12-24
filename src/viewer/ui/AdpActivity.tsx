/// <reference lib="esnext" />
import { CardHead } from './CardHead';
import { usePulse } from './usePulse';
import { pulseKey } from '../app/pulse';
import { useMemo, useRef } from 'react';
import { adpTotals, type AdpStore } from '../../shared/adp/mykplan';
import { adpRows, adpShown, type AdpSourceChip } from '../app/adp-sources';
import { activityPeriods, earliestDay, inPeriod, shownActivityPeriod } from '../app/activity';
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { ActivityPeriods } from './ActivityPeriods';
import { AdpHistoryTable } from './AdpHistoryTable';
import { siteDate, usd } from '../app/format';
import { useFill } from './useFill';
import { usePrefs } from './useStore';
import { memoWords } from './memoWords';

// The ADP 401k history (owner 2026-11-30: "ADP Activity", every transaction since the beginning), from the sheet's
// adp_mykplan_transactions: the same table as Fidelity Activity (ui/AdpHistoryTable.tsx: sort, filters, pick lists,
// drawn a part at a time), with periods; the totals on the title's line follow the filters
export const AdpActivity = memoWords(function AdpActivity({ store, hidden, today }: { store: AdpStore; hidden: readonly AdpSourceChip[]; today: string }) {
  const pr = usePrefs('adpActivityPeriod');
  const box = useRef<HTMLDivElement>(null);
  const { fill } = useFill(box, undefined, 240, true);
  // the rows of the money sources chosen in the navbar (app/adp-sources.ts), the newest first as on Fidelity Activity
  const all = useMemo(() => adpShown(adpRows(store.rows), hidden), [store, hidden]);
  // the pills grow with the 401k history read (every row, whatever money sources are shown); a saved period not covered yet draws All
  const periods = useMemo(() => activityPeriods(earliestDay(store.rows), today), [store, today]);
  const period = shownActivityPeriod(pr.adpActivityPeriod, periods);
  const rows = useMemo(() => inPeriod(all, period, today), [all, period, today]);
  // the box glows when a new 401k read brought new rows (app/pulse.ts)
  const glowing = usePulse({ key: pulseKey(store.rows.length, store.through), version: store.at, site: 'adp' }, t('Activity'));
  return (
    <section className="card flex min-h-0 flex-col gap-3" data-adp-activity data-pulse={glowing ? 'on' : undefined}>
      <AdpHistoryTable rows={rows} resetKey={`${hidden.join()}|${period}`} box={box} maxHeight={fill === null ? undefined : fill}
        head={(shown) => {
          const totals = adpTotals(shown);
          return (
            <CardHead title={t('401k history')} hint={t('Every row of the 401k history in the period: contributions, dividends, fees. Sort and filter by the column heads; the totals follow the rows found')} tools={<ActivityPeriods periods={periods} value={period} onChange={(p) => setPrefs({ adpActivityPeriod: p })} />}
              lead={(
                // the totals on the title's line, between the title and the periods (owner 2026-11-30)
                <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm" data-adp-totals>
                  <span><span className="text-muted">{t('My contributions')}</span> <span className="num font-semibold">{usd(totals.mine)}</span></span>
                  <span><span className="text-muted">{t('Employer')}</span> <span className="num font-semibold">{usd(totals.employer)}</span></span>
                  <span><span className="text-muted">{t('Dividends and earnings')}</span> <span className="num font-semibold">{usd(totals.dividends)}</span></span>
                  <span className="text-muted">{t('{n} rows', { n: shown.length })} · {t('newest row {day}', { day: siteDate(store.rows[store.rows.length - 1]?.date ?? store.through) })}</span>
                </div>
              )} />
          );
        }} />
    </section>
  );
});
