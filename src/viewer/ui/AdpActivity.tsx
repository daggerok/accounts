/// <reference lib="esnext" />
import { usePulse } from './usePulse';
import { pulseKey } from '../app/pulse';
import { memo, useMemo, useRef } from 'react';
import { adpTotals, type AdpStore } from '../../shared/adp/mykplan';
import { adpRows, adpShown, type AdpSourceChip } from '../app/adp-sources';
import { ACTIVITY_PERIODS, inPeriod } from '../app/activity';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { Pills } from './Pills';
import { AdpHistoryTable } from './AdpHistoryTable';
import { siteDate, usd } from './format';
import { useFill } from './useFill';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useStore } from './useStore';

// The ADP 401k history (owner 2026-11-30: "ADP Activity", every transaction since the beginning), from the sheet's
// adp_mykplan_transactions: the same table as Fidelity Activity (ui/AdpHistoryTable.tsx: sort, filters, pick lists,
// drawn a part at a time), with periods; the totals on the title's line follow the filters
const CARD_PAD = 22;

export const AdpActivity = memo(function AdpActivity({ store, hidden, today }: { store: AdpStore; hidden: readonly AdpSourceChip[]; today: string }) {
  const pr = useStore(prefs);
  const phone = useMedia(PHONE_QUERY);
  const box = useRef<HTMLDivElement>(null);
  const { fill } = useFill(box, undefined, 240, true);
  // the rows of the money sources chosen in the navbar (app/adp-sources.ts), the newest first as on Fidelity Activity
  const all = useMemo(() => adpShown(adpRows(store.rows), hidden), [store, hidden]);
  const rows = useMemo(() => inPeriod(all, pr.adpActivityPeriod, today), [all, pr.adpActivityPeriod, today]);
  // the box glows when a new 401k read brought new rows (app/pulse.ts)
  const glowing = usePulse({ key: pulseKey(store.rows.length, store.through), version: store.at, site: 'adp' }, t('ADP Activity'));
  return (
    <section className="card flex min-h-0 flex-col gap-3" data-adp-activity data-pulse={glowing ? 'on' : undefined}>
      <AdpHistoryTable rows={rows} resetKey={`${hidden.join()}|${pr.adpActivityPeriod}`} box={box} maxHeight={phone || fill === null ? undefined : fill - CARD_PAD}
        head={(shown) => {
          const totals = adpTotals(shown);
          return (
            <div className="card-head flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="text-lg font-semibold" style={{ color: 'var(--brand)' }}>{t('401k history')}</h2>
              {/* the totals on the title's line, between the title and the periods (owner 2026-11-30) */}
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm" data-adp-totals>
                <span><span className="text-slate-500 dark:text-slate-400">{t('My contributions')}</span> <span className="num font-semibold">{usd(totals.mine)}</span></span>
                <span><span className="text-slate-500 dark:text-slate-400">{t('Employer')}</span> <span className="num font-semibold">{usd(totals.employer)}</span></span>
                <span><span className="text-slate-500 dark:text-slate-400">{t('Dividends and earnings')}</span> <span className="num font-semibold">{usd(totals.dividends)}</span></span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{t('{n} rows', { n: shown.length })} · {t('newest row {day}', { day: siteDate(store.rows[store.rows.length - 1]?.date ?? store.through) })}</span>
              </div>
              <span className="card-tools -my-1 ml-auto flex items-center gap-2">
                <Pills items={ACTIVITY_PERIODS} value={pr.adpActivityPeriod} label={t('Activity of the last')} labelOf={(p) => (p === 'All' ? t('All') : p)} className="justify-end"
                  onChange={(p) => animate(() => setPrefs({ adpActivityPeriod: p }))} />
              </span>
            </div>
          );
        }} />
    </section>
  );
});
