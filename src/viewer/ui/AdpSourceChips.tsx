/// <reference lib="esnext" />
import { ADP_SOURCES, allSources, onlySource, toggleSource, type AdpSourceChip } from '../app/adp-sources';
import { t } from '../app/i18n';
import { Chip } from './Chip';
import { EdgeScrollRow } from './EdgeScrollRow';

// The navbar strip of the ADP pages (owner 2026-11-30): the money sources of the 401k in place of the Fidelity accounts,
// with the look and the keys of the accounts strip (ui/Chip.tsx). A click on a source shows only it, its checkbox adds or removes it, All
// sources shows every one or none (rules in app/adp-sources.ts)
const NAME = (): Record<AdpSourceChip, string> => ({ roth: t('Roth'), pretax: t('Pre-tax'), employer: t('Employer'), other: t('Earnings and other') });
const HINT = (): Record<AdpSourceChip, string> => ({
  roth: t('Your Roth contributions: taxed now, tax-free later'),
  pretax: t('Your pre-tax contributions: taxed when taken out'),
  employer: t('The employer match and other employer money'),
  other: t('Dividends and earnings, transfers and fees: the rows with no source'),
});

// every chip always, rows or not (owner 2026-11-30: controls always shown, so the strip never jumps)
export function AdpSourceChips({ hidden, className, onChange }: { hidden: readonly AdpSourceChip[]; className?: string; onChange: (hidden: AdpSourceChip[]) => void }) {
  const present = ADP_SOURCES;
  const shown = present.filter((s) => hidden.indexOf(s) < 0);
  const name = NAME();
  const hint = HINT();
  return (
    // the shape of the accounts strip (ui/ScopeStrip.tsx): All sources stays on the left and the sources after it scroll
    // in their own row with the faded edge and ‹ ›, so on a phone the strip never widens the page (owner 2026-12-05 on a
    // phone: "on mobile I see ugly shit", the page slid sideways under the chips)
    <div className={`flex min-w-0 items-center justify-center gap-1.5 ${className ?? ''}`} data-adp-sources>
      <Chip kind="all" active={hidden.length === 0} label={t('All sources')} title={t('Show every source')} press={() => onChange([])} data-source="all"
        check={{ checked: shown.length === present.length, mixed: shown.length > 0, label: t('Show {name}', { name: t('All sources') }), onChange: () => onChange(allSources(hidden)) }} />
      {/* a grid cell of minmax(0, max-content): as wide as the chips when they fit, and it adds nothing to the header's
          smallest width, so on a phone the row scrolls instead of widening the page (ScopeStrip gets the same from .hslide) */}
      <div className="grid min-w-0 grid-cols-[minmax(0,max-content)]">
      <EdgeScrollRow label={t('Money sources')} items="[data-source]" prevLabel={t('Previous sources')} nextLabel={t('Next sources')}>
      {present.map((s) => {
        const only = onlySource(s);
        const isOnly = only.every((x) => hidden.indexOf(x) >= 0) && hidden.indexOf(s) < 0;
        return (
          <Chip key={s} kind="account" active={isOnly} label={name[s]} title={hint[s]} press={() => onChange(only)} data-source={s}
            check={{ checked: hidden.indexOf(s) < 0, label: t('Show {name}', { name: name[s] }), onChange: () => onChange(toggleSource(hidden, s)) }} />
        );
      })}
      </EdgeScrollRow>
      </div>
    </div>
  );
}
