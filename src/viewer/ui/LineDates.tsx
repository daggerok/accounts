/// <reference lib="esnext" />
import { useEffect, useId, useState } from 'react';
import type { DayRange } from '../app/growth';
import { siteDate } from '../app/format';
import { t } from '../app/i18n';
import { DateField } from './DateField';

// The typed dates of a line chart (owner 2026-12-22: "a custom date range"), under the period pills of the Portfolio value
// and Performance cards. `shown`: the days drawn. A date inside the history (`first` to `last`) moves the chart at once; one
// outside it, or half typed, changes nothing and the field goes back to the day drawn when it is left. A label
// and its field wrap together on a phone
export function LineDates({ name, shown, first, last, onRange }: { name: string; shown: DayRange; first: string; last: string; onRange: (from: string, to: string) => void }) {
  const id = useId();
  const [a, setA] = useState(shown.from);
  const [b, setB] = useState(shown.to);
  const back = (): void => { setA(shown.from); setB(shown.to); };
  useEffect(back, [shown.from, shown.to]);
  const inside = (v: string): boolean => v >= first && v <= last;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-line-dates={name}>
      <span className="flex items-center gap-x-2"><DateField id={`${id}-from`} label={t('From')} value={a} min={first} max={last} onChange={(v) => { setA(v); if (inside(v)) onRange(v, shown.to); }} onBlur={back} mark="dates-from" /></span>
      <span className="flex items-center gap-x-2"><DateField id={`${id}-to`} label={t('To')} value={b} min={first} max={last} onChange={(v) => { setB(v); if (inside(v)) onRange(shown.from, v); }} onBlur={back} mark="dates-to" /></span>
      <span className="text-muted">{t('The balances are read from {from} to {to}', { from: siteDate(first), to: siteDate(last) })}</span>
    </div>
  );
}
