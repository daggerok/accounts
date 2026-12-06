import { hasSwitch, summaryMode } from '../app/combined';
import { t } from '../app/i18n';
import { SUMMARY_VIEWS, prefs, setPrefs } from '../app/prefs';
import { Pills } from './Pills';
import { animate } from './animate';
import { useStore } from './useStore';

/**
 * Combined | Separate of the Summary with both Fidelity and the 401k in the scope, in the tabs panel on the right after
 * "As of" (owner 2026-12-06: As of, then Combined | Separate, then the words "without Prefix Separate:/Combined"). The
 * words of the chosen view follow the pills on a wide screen and are the tooltip everywhere; one source alone draws
 * nothing (app/combined.ts hasSwitch). The pills and the words are as far apart as As of and the pills (24 px, the gap of
 * the panel; owner 2026-12-06: "inconsistent spacing")
 */
export function SummaryViewSwitch({ have }: { have: { fidelity: boolean; k401: boolean } }) {
  const view = useStore(prefs).summaryView;
  if (!hasSwitch(summaryMode(have, view))) return null;
  const words = view === 'combined'
    ? t('One set of numbers for everything ticked, then what cannot be combined')
    : t('Fidelity first, then ADP 401k, each as on its own page');
  return (
    <div className="flex items-center gap-x-6 max-sm:basis-full max-sm:justify-center" title={words} data-summary-view>
      <Pills items={SUMMARY_VIEWS} value={view} label={t('Fidelity and the 401k')} labelOf={(v) => (v === 'combined' ? t('Combined') : t('Separate'))}
        onChange={(v) => animate(() => setPrefs({ summaryView: v }))} />
      <span className="hidden text-xs leading-none text-slate-500 xl:inline dark:text-slate-400" data-summary-words>{words}</span>
    </div>
  );
}
