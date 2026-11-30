/// <reference lib="esnext" />
import type { AdpTxn } from '../../shared/adp/mykplan';
import { allSources, onlySource, sourcesIn, toggleSource, type AdpSourceChip } from '../app/adp-sources';
import { chipActivates } from '../app/focus';
import { t } from '../app/i18n';
import { Check } from './Check';
import { chipClass } from './chip';

// The navbar strip of the ADP pages (owner 2026-11-30): the money sources of the 401k in place of the Fidelity accounts,
// with the look of the accounts strip (chip.ts). A click on a source shows only it, its checkbox adds or removes it, All
// sources shows every one or none (rules in app/adp-sources.ts)
const NAME = (): Record<AdpSourceChip, string> => ({ roth: t('Roth'), pretax: t('Pre-tax'), employer: t('Employer'), other: t('Earnings and other') });
const HINT = (): Record<AdpSourceChip, string> => ({
  roth: t('Your Roth contributions: taxed now, tax-free later'),
  pretax: t('Your pre-tax contributions: taxed when taken out'),
  employer: t('The employer match and other employer money'),
  other: t('Dividends and earnings, transfers and fees: the rows with no source'),
});
const press = (go: () => void) => (e: React.KeyboardEvent) => { if (chipActivates(e.key, e.target === e.currentTarget)) { e.preventDefault(); go(); } };

export function AdpSourceChips({ rows, hidden, className, onChange }: { rows: readonly AdpTxn[]; hidden: readonly AdpSourceChip[]; className?: string; onChange: (hidden: AdpSourceChip[]) => void }) {
  const present = sourcesIn(rows);
  const shown = present.filter((s) => hidden.indexOf(s) < 0);
  const name = NAME();
  const hint = HINT();
  return (
    <div className={`flex min-w-0 items-center justify-center gap-1.5 overflow-x-auto ${className ?? ''}`} data-adp-sources>
      <div role="button" tabIndex={0} className={chipClass('all', hidden.length === 0)} title={t('Show every source')}
        onClick={() => onChange([])} onKeyDown={press(() => onChange([]))} data-source="all">
        <Check checked={shown.length === present.length} mixed={shown.length > 0} label={t('Show {name}', { name: t('All sources') })}
          onChange={() => onChange(allSources(hidden, present))} />
        <span>{t('All sources')}</span>
      </div>
      {present.map((s) => {
        const only = onlySource(s);
        const isOnly = only.every((x) => hidden.indexOf(x) >= 0) && hidden.indexOf(s) < 0;
        return (
          <div key={s} role="button" tabIndex={0} className={chipClass('account', isOnly && present.length > 1)} title={hint[s]}
            onClick={() => onChange(only)} onKeyDown={press(() => onChange(only))} data-source={s}>
            <Check checked={hidden.indexOf(s) < 0} label={t('Show {name}', { name: name[s] })} onChange={() => onChange(toggleSource(hidden, s))} />
            <span>{name[s]}</span>
          </div>
        );
      })}
    </div>
  );
}
