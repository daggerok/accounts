/// <reference lib="esnext" />
import { useState } from 'react';
import { STATUSES, cellSum, pickDay, type CalPayment, type Cell, type ExDate } from '../app/dividend-calendar';
import { pct, usd } from '../app/format';
import { REGULAR } from '../app/payout-type';
import { lang, t } from '../app/i18n';
import { BAR, EX_MARK, payTip, statusName, typeName } from './calendarLook';
import { CALENDAR_LIST, CalendarRow } from './CalendarRow';
import { Empty } from './Empty';
import { ExList } from './ExList';
import { useStore } from './useStore';

// The month of the Dividend calendar on a phone (owner 2026-12-27): seven narrow days with the number, the sum and a
// mark for each status and for an ex date; a tap on a day lists it under the month. The caller keys it by the month, so
// a tapped day is forgotten when the month changes (app/dividend-calendar.ts pickDay says which day is listed then)
export function CompactMonth({ month, today, grid, names, days, exByDay }: { month: string; today: string; grid: Cell[][]; names: string[]; days: Map<string, { payments: CalPayment[]; usd: number }>; exByDay: Map<string, ExDate[]> }) {
  const language = useStore(lang);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = pickDay(month, today, [...Array.from(days.keys()), ...Array.from(exByDay.keys())], picked);
  const dayName = (date: string): string => new Intl.DateTimeFormat(language, { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  const day = selected ? days.get(selected) : undefined;
  const exs = selected ? exByDay.get(selected) ?? [] : [];
  const label = (date: string): string => {
    const d = days.get(date);
    const ex = exByDay.get(date);
    const parts = [d && `${usd(d.usd)}, ${d.payments.map((p) => p.symbol).join(', ')}`, ex && `${t('Ex-date')}: ${ex.map((e) => e.symbol).join(', ')}`].filter(Boolean);
    return `${dayName(date)}: ${parts.length ? parts.join(', ') : t('No payments on this day')}`;
  };
  return (
    <div className="flex flex-col gap-3" data-cal-compact>
      <div>
        <div className="grid grid-cols-7 gap-0.5 pb-1 text-center text-xs text-muted">{names.map((n) => <div key={n}>{n}</div>)}</div>
        <div className="grid grid-cols-7 gap-0.5">
          {grid.flat().map((c) => {
            const n = Number(c.date.slice(8));
            if (!c.inMonth) return <div key={c.date} className="pt-1 text-center text-xs text-muted opacity-40" data-day={c.date}>{n}</div>;
            const d = days.get(c.date);
            const on = c.date === selected;
            return (
              <button key={c.date} type="button" className={`flex min-h-12 min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-md border py-1 ${on ? 'border-brand bg-brand/15' : 'border-slate-100 dark:border-slate-800'}`}
                aria-label={label(c.date)} aria-pressed={on} aria-current={c.date === today ? 'date' : undefined} onClick={() => setPicked(c.date)} data-day={c.date}>
                <span className={`flex h-5 min-w-5 items-center justify-center rounded-full text-xs ${c.date === today ? 'font-semibold text-white dark:text-slate-900' : 'text-muted'}`} style={c.date === today ? { background: 'var(--brand)' } : undefined}>{n}</span>
                <span className="num h-4 whitespace-nowrap text-[0.625rem] font-medium" data-day-sum>{d && cellSum(d.usd)}</span>
                <span className="flex h-2 items-center gap-0.5" aria-hidden="true">
                  {STATUSES.filter((s) => d?.payments.some((p) => p.status === s)).map((s) => <span key={s} className={`size-1.5 rounded-sm ${BAR[s]}`} data-mark={s} />)}
                  {exByDay.has(c.date) && <span className={`size-2 rounded-sm ${EX_MARK}`} data-mark="ex" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {selected ? (
        <div className="flex flex-col gap-2" data-cal-day-list={selected}>
          <h3 className="flex justify-between gap-3 text-sm font-semibold" aria-live="polite"><span>{dayName(selected)}</span>{day && <span className="num">{usd(day.usd)}</span>}</h3>
          {day && (
            <ul className={CALENDAR_LIST}>
              {day.payments.map((p) => (
                <CalendarRow key={`${p.symbol}${p.status}${p.type}`} symbol={p.symbol} description={p.description} data-pay={p.symbol} data-status={p.status}>
                  <div className="num font-medium" title={payTip(p)}>{usd(p.usd)}</div>
                  <div className="flex items-center justify-end gap-1.5 text-xs text-muted"><span className={`size-2.5 rounded-sm ${BAR[p.status]}`} />{statusName(p.status)}{p.type && p.type !== REGULAR && <span className="font-semibold text-brand">{typeName(p.type)}</span>}{p.rate !== undefined && <span className="num">{pct(p.rate)}</span>}</div>
                </CalendarRow>
              ))}
            </ul>
          )}
          {exs.length > 0 && <ExList rows={exs} dated={false} />}
          {!day && !exs.length && <p className="text-sm text-muted">{t('No payments on this day')}</p>}
        </div>
      ) : <Empty text={t('No payments in this month')} name="cal-month" />}
    </div>
  );
}
