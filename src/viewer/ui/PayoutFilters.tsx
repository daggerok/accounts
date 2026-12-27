/// <reference lib="esnext" />
import { ALL } from '../app/dividend-calendar';
import { t } from '../app/i18n';
import { frequencyName, frequencyTip, typeName, typeTip } from './calendarLook';
import { Pills } from './Pills';

// The Type and Frequency filters of the Dividend calendar (owner 2026-12-27) and the line that says what is left out.
// They stand in the card of the year and act on the whole page: the bars, the month, the list and the sums
function Row({ name, hint, items, value, labelOf, tipOf, onChange }: { name: string; hint: string; items: readonly string[]; value: string; labelOf: (v: string) => string; tipOf: (v: string) => string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted sm:w-20" title={hint}>{name}</span>
      <Pills items={items} value={value} label={name} labelOf={labelOf} tipOf={tipOf} onChange={onChange} />
    </div>
  );
}

export function PayoutFilters({ types, type, onType, frequencies, frequency, onFrequency }: { types: readonly string[]; type: string; onType: (v: string) => void; frequencies: readonly string[]; frequency: string; onFrequency: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-2" data-payout-filters>
      <Row name={t('Type')} hint={t('What kind of dividend it is, as Fidelity lists it: Regular comes again and again, Special is a one-time extra')} items={types} value={type} labelOf={typeName} tipOf={typeTip} onChange={onType} />
      <Row name={t('Frequency')} hint={t('How often the company or fund pays: a quarterly payer sends money 4 times a year')} items={frequencies} value={frequency} labelOf={frequencyName} tipOf={frequencyTip} onChange={onFrequency} />
    </div>
  );
}

/** what is shown: everything, or the chosen filters with how many payments they leave and a button that drops them */
export function FilteredLine({ picks, shown, of, onClear, name }: { picks: readonly string[]; shown: number; of: number; onClear: () => void; name: string }) {
  return (
    <p className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-muted" aria-live="polite" data-filtered={name}>
      {picks.length === 0 ? t('No filter: all payments are shown ({of})', { of }) : (
        <>
          <span><span className="font-semibold text-brand">{t('Filtered')}: {picks.join(', ')}</span> · {t('{shown} of {of} payments', { shown, of })}</span>
          <button type="button" className="hit rounded-md border border-brand-ring px-2 font-medium leading-5 text-brand-strong hover:bg-brand-soft" onClick={onClear}>{t('Clear Filters')}</button>
        </>
      )}
    </p>
  );
}

/** the chosen filters by name, without the ones that show everything */
export const pickNames = (status: string | null, type: string, frequency: string): string[] =>
  [status, type === ALL ? null : typeName(type), frequency === ALL ? null : frequencyName(frequency)].filter((x): x is string => x !== null);
