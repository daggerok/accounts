/// <reference lib="esnext" />
// A row of quick filter chips above a table (plan etf-strategy-enums section 6, P4): each writes its words into the column
// filters and is on while they are there. Every chip is always drawn; one with nothing to read is switched off and says why
import { chipOn, toggleChip } from '../../shared/filter-chips';
import type { CriteriaState } from '../app/criteria-feed';
import type { EtfChip } from '../app/etf-chips';
import { t } from '../app/i18n';
import { prefs, type Prefs } from '../app/prefs';
import { Chip } from './Chip';
import { EdgeScrollRow } from './EdgeScrollRow';

/** why a chip cannot work with the data at hand, '' when it can */
function reasonOf(chip: EtfChip, state: CriteriaState | null): string {
  const need = chip.needsVerified;
  if (need) return Object.values(state?.profile?.entries ?? {}).some((e) => e[need.field].some((b) => b.id === need.id && b.verified)) ? '' : need.reason();
  if (chip.needs === 'profile' && !state?.profile) return t('Switched off: no badge data from the ETFs hub yet');
  if (chip.needs === 'versus' && !state?.etfs?.defs.length) return t('Switched off: no comparison data from the ETFs hub yet');
  return '';
}

export function FilterChips({ chips, filters, state, onChange }: { chips: readonly EtfChip[]; filters: Record<string, string>; state: CriteriaState | null; onChange: (patch: Pick<Prefs, 'filters' | 'hidden'>) => void }) {
  // pressed on: the chip's columns are shown, so what was filtered can be seen
  const press = (chip: EtfChip): void => {
    const cur = prefs.get();
    const turnsOn = !chipOn(cur.filters, chip);
    onChange({ filters: toggleChip(cur.filters, chip), hidden: turnsOn ? cur.hidden.filter((k) => !(k in chip.filters)) : cur.hidden });
  };
  return (
    // the line ends at the right edge when the chips fit, and scrolls from the first one when they do not
    <div className="flex-none" data-filter-chips>
      <EdgeScrollRow prevLabel={t('Previous filters')} nextLabel={t('Next filters')} items="[data-chip]" label={t('Quick filters')} className="[&_[data-strip-row]>:first-child]:ml-auto">
        {chips.map((chip) => {
          const active = chipOn(filters, chip);
          const reason = reasonOf(chip, state);
          // one that is on can always be taken off
          const off = !!reason && !active;
          return <Chip key={chip.id} kind="part" active={active} off={off} label={chip.label()} press={() => press(chip)}
            title={off ? `${reason}\n${chip.hint()}` : chip.hint()} aria-pressed={active} data-chip={chip.id} />;
        })}
      </EdgeScrollRow>
    </div>
  );
}
