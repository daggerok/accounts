/// <reference lib="esnext" />
import type { AdpStore } from '../../shared/adp/mykplan';
import type { Account, Dataset } from '../../shared/model';
import type { AdpSourceChip } from '../app/adp-sources';
import { summaryMode, summarySections } from '../app/combined';
import { t } from '../app/i18n';
import { SUMMARY_VIEWS, prefs, setPrefs } from '../app/prefs';
import { AdpSummary } from './AdpSummary';
import { CombinedSummary } from './CombinedSummary';
import { Pills } from './Pills';
import { Summary } from './Summary';
import { animate } from './animate';
import { useStore } from './useStore';

// Summary of the scope tree (owner 2026-12-03): Fidelity alone is exactly today's Fidelity Summary, the 401k alone today's
// ADP Summary, both: a Separate | Combined switch (Combined first, remembered: the owner took Fable's pick), Separate =
// Fidelity first, then ADP mykplan ("Order: Fidelity first, then ADP mykplan"); Combined = one set of numbers, then what
// cannot be combined of each (app/combined.ts summarySections)

/** the head of one source's part of a page that shows several */
export function SourceHead({ name, note }: { name: string; note?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 lg:mb-4" data-source-head>
      <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">{name}</h2>
      {note && <span className="text-xs text-slate-500 dark:text-slate-400">{note}</span>}
    </div>
  );
}

export function ScopeSummary({ ds, accounts, adp, hidden, title, fidelityTitle, titleHint, today }: {
  ds: Dataset | null; accounts: Account[]; adp: AdpStore | null; hidden: readonly AdpSourceChip[];
  title: string; fidelityTitle: string; titleHint?: string; today: string;
}) {
  const view = useStore(prefs).summaryView;
  const fidelity = ds && accounts.length ? ds : null;
  const mode = summaryMode({ fidelity: !!fidelity, k401: !!adp }, view);
  const gap = 'mt-8 lg:mt-10';
  return (
    <div className="flex flex-col" data-scope-summary={mode}>
      {summarySections(mode).map((s, i) => {
        const top = i > 1 ? gap : '';
        if (s === 'switch') {
          return (
            <div key={s} className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 lg:mb-6" data-summary-view>
              <Pills items={SUMMARY_VIEWS} value={view} label={t('Fidelity and the 401k')} labelOf={(v) => (v === 'combined' ? t('Combined') : t('Separate'))}
                onChange={(v) => animate(() => setPrefs({ summaryView: v }))} />
              <span className="text-xs text-slate-500 dark:text-slate-400">{view === 'combined'
                ? t('Combined: one set of numbers for everything ticked, then what cannot be combined')
                : t('Separate: Fidelity first, then ADP mykplan, each as on its own page')}</span>
            </div>
          );
        }
        if (s === 'fidelity' && fidelity) {
          if (mode === 'fidelity') return <Summary key={s} ds={fidelity} accounts={accounts} title={title} titleHint={titleHint} today={today} />;
          return <div key={s} className={top}><SourceHead name={t('Fidelity')} /><Summary ds={fidelity} accounts={accounts} title={fidelityTitle} titleHint={titleHint} today={today} /></div>;
        }
        if (s === 'k401' && adp) {
          if (mode === 'k401') return <AdpSummary key={s} store={adp} hidden={hidden} today={today} />;
          return <div key={s} className={top}><SourceHead name={t('ADP mykplan 401k')} /><AdpSummary store={adp} hidden={hidden} today={today} /></div>;
        }
        if (s === 'combined' && fidelity && adp) return <CombinedSummary key={s} ds={fidelity} accounts={accounts} adp={adp} title={title} today={today} />;
        if (s === 'fidelityOnly' && fidelity) {
          return <div key={s} className={top}><SourceHead name={t('Fidelity only')} note={t('needs prices and pay dates of positions, which the 401k does not have')} /><Summary ds={fidelity} accounts={accounts} title={fidelityTitle} today={today} rest /></div>;
        }
        if (s === 'k401Only' && adp) {
          return <div key={s} className={top}><SourceHead name={t('ADP mykplan 401k only')} note={t('follows the money sources ticked under 401k in the strip')} /><AdpSummary store={adp} hidden={hidden} today={today} rest /></div>;
        }
        return null;
      })}
    </div>
  );
}
