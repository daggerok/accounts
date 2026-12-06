/// <reference lib="esnext" />
import type { AdpStore } from '../../shared/adp/mykplan';
import type { Account, Dataset } from '../../shared/model';
import type { AdpSourceChip } from '../app/adp-sources';
import { summaryMode, summarySections } from '../app/combined';
import { t } from '../app/i18n';
import { prefs } from '../app/prefs';
import { AdpSummary } from './AdpSummary';
import { CombinedSummary } from './CombinedSummary';
import { Summary } from './Summary';
import { useStore } from './useStore';

// Summary of the scope tree (owner 2026-12-03): Fidelity alone is exactly today's Fidelity Summary, the 401k alone today's
// ADP Summary, both: a Separate | Combined switch (Combined first, remembered: the owner took Fable's pick), Separate =
// Fidelity first, then ADP 401k ("Order: Fidelity first, then ADP mykplan"); Combined = one set of numbers, then what
// cannot be combined of each (app/combined.ts summarySections). The switch stands in the tabs panel (ui/SummaryViewSwitch.tsx)

/** the head of one source's part of a page that shows several */
export function SourceHead({ name, note }: { name: string; note?: string }) {
  return (
    // a panel like the one of the tabs (owner 2026-12-06: "sections separation with the panel similar to this ... simply
    // our textes only"): the same box, padding and line height, as far from the cards as the cards are from each other.
    // Only in Combined, before what cannot be combined; Separate has none (owner 2026-12-06: "we definitely no need these
    // panel on separate view"), its first card carries the name
    <div className="mb-4 flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-slate-200 bg-white px-6 py-2 lg:mb-6 dark:border-slate-700 dark:bg-slate-900" data-source-head>
      <h2 className="text-sm font-medium leading-none text-slate-700 lg:text-base dark:text-slate-200">{name}</h2>
      {note && <span className="text-xs leading-none text-slate-500 dark:text-slate-400">{note}</span>}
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
  // the sources are as far apart as the cards inside them (16 px, 24 px from lg: Summary's columns gap and card margin;
  // owner 2026-12-06: "inconsistent spacing" between the Fidelity cards and the ADP 401k card under them)
  const gap = 'mt-4 lg:mt-6';
  return (
    <div className="flex flex-col" data-scope-summary={mode}>
      {summarySections(mode).map((s, i) => {
        const top = i > 0 ? gap : '';
        if (s === 'fidelity' && fidelity) {
          if (mode === 'fidelity') return <Summary key={s} ds={fidelity} accounts={accounts} title={title} titleHint={titleHint} today={today} />;
          return <div key={s} className={top}><Summary ds={fidelity} accounts={accounts} title={fidelityTitle} titleHint={titleHint} today={today} /></div>;
        }
        if (s === 'k401' && adp) {
          if (mode === 'k401') return <AdpSummary key={s} store={adp} hidden={hidden} today={today} />;
          return <div key={s} className={top}><AdpSummary store={adp} hidden={hidden} today={today} fit /></div>;
        }
        if (s === 'combined' && fidelity && adp) return <CombinedSummary key={s} ds={fidelity} accounts={accounts} adp={adp} title={title} today={today} />;
        if (s === 'fidelityOnly' && fidelity) {
          return <div key={s} className={top}><SourceHead name={t('Fidelity')} note={t('needs prices and pay dates of positions, which the 401k does not have')} /><Summary ds={fidelity} accounts={accounts} title={fidelityTitle} today={today} rest /></div>;
        }
        if (s === 'k401Only' && adp) {
          return <div key={s} className={top}><SourceHead name={t('ADP 401k')} note={t('follows the money sources ticked under 401k in the strip')} /><AdpSummary store={adp} hidden={hidden} today={today} rest /></div>;
        }
        return null;
      })}
    </div>
  );
}
