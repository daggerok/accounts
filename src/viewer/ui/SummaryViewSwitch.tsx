import { hasSwitch, summaryMode } from '../app/combined';
import { t } from '../app/i18n';
import { SUMMARY_VIEWS, setPrefs } from '../app/prefs';
import { Pills } from './Pills';
import { animate } from './animate';
import { usePref } from './useStore';

/** the letter on the pill, the full name (aria-label and the head of the tooltip) and what the view shows */
const VIEW = {
  combined: () => ({ letter: 'C', name: t('Combined'), line: t('Fidelity and the 401k summed into one set of numbers, then what cannot be combined') }),
  separate: () => ({ letter: 'S', name: t('Separate'), line: t('The Fidelity cards, then the 401k cards, each with its own numbers') }),
};

/**
 * Combined | Separate of the Summary with both Fidelity and the 401k in the scope, in the tabs panel on the right after
 * "As of". The pills are C and S, so the panel stays one row on a wide screen (owner 2026-12-25); each tells its full
 * name and what it shows in its tooltip. One source alone draws nothing (app/combined.ts hasSwitch)
 */
export function SummaryViewSwitch({ have }: { have: { fidelity: boolean; k401: boolean } }) {
  const view = usePref('summaryView');
  if (!hasSwitch(summaryMode(have, view))) return null;
  return (
    <div className="flex items-center" data-summary-view>
      <Pills items={SUMMARY_VIEWS} value={view} label={t('Fidelity and the 401k')} labelOf={(v) => VIEW[v]().letter} nameOf={(v) => VIEW[v]().name}
        tipOf={(v) => <><b>{VIEW[v]().name}</b><span>{VIEW[v]().line}</span></>} onChange={(v) => animate(() => setPrefs({ summaryView: v }))} />
    </div>
  );
}
