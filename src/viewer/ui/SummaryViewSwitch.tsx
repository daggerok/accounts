import { hasSwitch, summaryMode } from '../app/combined';
import { t } from '../app/i18n';
import { SUMMARY_VIEWS, prefs, setPrefs } from '../app/prefs';
import { Pills } from './Pills';
import { animate } from './animate';
import { useStore } from './useStore';

/**
 * Combined | Separate of the Summary with both Fidelity and the 401k in the scope, in the tabs panel on the right before
 * "As of" (owner 2026-12-05: "can we move this on a panel above (right side) before this"). The words of the chosen view
 * stand before the pills on a wide screen (owner 2026-12-05: the words, then Combined | Separate) and are the tooltip
 * everywhere; one source alone draws nothing (app/combined.ts hasSwitch)
 */
export function SummaryViewSwitch({ have }: { have: { fidelity: boolean; k401: boolean } }) {
  const view = useStore(prefs).summaryView;
  if (!hasSwitch(summaryMode(have, view))) return null;
  const words = view === 'combined'
    ? t('Combined: one set of numbers for everything ticked, then what cannot be combined')
    : t('Separate: Fidelity first, then ADP 401k, each as on its own page');
  return (
    <div className="flex items-center gap-x-3 max-sm:basis-full max-sm:justify-center" title={words} data-summary-view>
      <span className="hidden text-xs leading-none text-slate-500 xl:inline dark:text-slate-400">{words}</span>
      <Pills items={SUMMARY_VIEWS} value={view} label={t('Fidelity and the 401k')} labelOf={(v) => (v === 'combined' ? t('Combined') : t('Separate'))}
        onChange={(v) => animate(() => setPrefs({ summaryView: v }))} />
    </div>
  );
}
