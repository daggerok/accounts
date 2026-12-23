/// <reference lib="esnext" />
import { useId, useState } from 'react';
import { siteDate } from '../app/format';
import { rangeFits, type DayRange } from '../app/growth';
import { t } from '../app/i18n';
import { DateField } from './DateField';

// From, To and Done of a dropdown (ui/DropMenu.tsx): the Custom timeframe of Closed and the Dates of the Growth analytics
// lines. Nothing changes until Done or Enter. `within`: the days there are; other dates are refused, Done is off and the
// line under the fields says why. `mark` names the fields and the button for the tests: data-<mark>-from, -to, -done
export function DateRangeForm({ from, to, within, onDone, mark }: { from: string; to: string; within?: DayRange; onDone: (from: string, to: string) => void; mark: string }) {
  const id = useId();
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const ok = !within || rangeFits({ from: a, to: b }, within);
  const days = within && { from: siteDate(within.from), to: siteDate(within.to) };
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (ok) onDone(a, b); }}>
      <div className="mt-1 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1.5 px-1 text-xs">
        <DateField id={`${id}-from`} label={t('From')} value={a} min={within?.from} max={within ? within.to : b} onChange={setA} mark={`${mark}-from`} />
        <DateField id={`${id}-to`} label={t('To')} value={b} min={within ? within.from : a} max={within?.to} onChange={setB} mark={`${mark}-to`} />
      </div>
      {days && <p className={`mt-1.5 px-1 text-xs ${ok ? 'text-muted' : 'loss'}`} aria-live="polite" {...{ [`data-${mark}-note`]: ok ? 'ok' : 'refused' }}>{ok ? t('Balances: {from} to {to}', days) : t('Choose two days from {from} to {to}, From before To', days)}</p>}
      <button type="submit" disabled={!ok} className="mt-2 w-full rounded-md bg-brand py-1 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-900" {...{ [`data-${mark}-done`]: true }}>{t('Done')}</button>
    </form>
  );
}
