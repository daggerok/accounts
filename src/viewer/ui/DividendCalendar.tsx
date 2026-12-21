/// <reference lib="esnext" />
import { memo, useMemo, useState } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { addDays } from '../../shared/dates';
import type { TxnStore } from '../../shared/transactions';
import { pickTab } from '../app/alloc-tab';
import { positionsIn } from '../app/derive';
import { yieldFigures } from '../app/div-analytics';
import { STATUSES, byStatus, calendarPayments, clampOffset, dayPayments, monthGrid, monthSums, monthStart, openMonth, slotOf, stats, stepMonth, total, yearMonths, MAX_OFFSET, type CalPayment, type Status } from '../app/dividend-calendar';
import { pct, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { Card } from './Card';
import { CardRow } from './CardRow';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { MonthBars } from './MonthBars';
import { Pills } from './Pills';
import { Stepper } from './Stepper';
import { SymbolBadge } from './SymbolBadge';
import { TickerButton } from './TickerButton';
import { usePrefs, useStore } from './useStore';

// The Dividend calendar page (owner 2026-12-21, after Snowball): a year of dividends by month, split by status, and a
// month as a calendar or a list. Everything comes from app/dividend-calendar.ts, which uses only what the app already
// has (the positions of the shown accounts and the transactions history); the component draws and keeps the choices
const VIEWS = ['calendar', 'list'] as const;
type View = (typeof VIEWS)[number];
const FILTERS = ['all', ...STATUSES] as const;
type Filter = (typeof FILTERS)[number];
const viewName = (v: View): string => (v === 'calendar' ? t('Calendar') : t('List'));
const statusName = (s: Status): string => (s === 'received' ? t('Received') : s === 'declared' ? t('Declared') : t('Estimated'));
const filterName = (f: Filter): string => (f === 'all' ? t('All') : statusName(f));
// a status keeps one look in the bars, the tiles and the list: received grey, declared the brand colour, estimated the brand colour lighter
const BAR: Record<Status, string> = { received: 'bg-slate-400 dark:bg-slate-500', declared: 'bg-brand', estimated: 'bg-brand/40' };
const EDGE: Record<Status, string> = { received: 'border-slate-400 dark:border-slate-500', declared: 'border-brand', estimated: 'border-brand/40' };
const monthLabel = (month: string, l: string): string => new Intl.DateTimeFormat(l, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const monthShort = (month: string, l: string): string => new Intl.DateTimeFormat(l, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const weekdays = (l: string): string[] => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(l, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 20 + i))));
const tip = (p: CalPayment): string => [p.description || p.symbol, `${statusName(p.status)}: ${usd(p.usd)}`, p.rate !== undefined ? `${t('Yield')}: ${pct(p.rate)}` : ''].filter(Boolean).join('\n');

function Tile({ p }: { p: CalPayment }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 rounded-md border-l-2 bg-slate-100 px-1.5 py-1 text-[0.65rem] dark:bg-slate-800 ${EDGE[p.status]}`} title={tip(p)} data-tile={p.symbol} data-status={p.status}>
      <div className="flex min-w-0 items-center gap-1"><SymbolBadge symbol={p.symbol} color={`var(--s${slotOf(p.symbol)})`} size="size-5" /><span className="truncate font-semibold"><TickerButton symbol={p.symbol} /></span></div>
      {p.description && <div className="truncate text-muted">{p.description}</div>}
      <div className="num flex justify-between gap-1"><span>{usd(p.usd)}</span>{p.rate !== undefined && <span className="text-muted">{pct(p.rate)}</span>}</div>
    </div>
  );
}

export const DividendCalendar = memo(function DividendCalendar({ ds, accounts, store, today }: { ds: Dataset; accounts: Account[]; store: TxnStore | null; today: string }) {
  const language = useStore(lang);
  const pr = usePrefs('allocTab');
  const save = (key: string) => (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [key]: v } }));
  const view = pickTab(VIEWS, pr.allocTab['cal-view']) as View;
  const filter = pickTab(FILTERS, pr.allocTab['cal-status']) as Filter;
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const months = useMemo(() => yearMonths(today, offset), [today, offset]);
  const month = picked && months.includes(picked) ? picked : openMonth(today, months);
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const numbers = useMemo(() => new Set(accounts.map((a) => a.number)), [accounts]);
  const from = `${months[0]}-01`;
  const to = addDays(monthStart(`${months[11]}-01`, 1), -1);
  const all = useMemo(() => calendarPayments(ps, store?.rows ?? [], numbers, today, from, to), [ps, store, numbers, today, from, to]);
  const shown = useMemo(() => byStatus(all, filter), [all, filter]);
  const sums = useMemo(() => monthSums(shown, months), [shown, months]);
  const bars = useMemo(() => sums.map((s) => ({ month: s.month, usd: s.usd, parts: STATUSES.map((k) => ({ key: k, usd: s[k], className: BAR[k] })) })), [sums]);
  const figures = useMemo(() => yieldFigures(ps), [ps]);
  const st = useMemo(() => stats(figures.income, all, today), [figures, all, today]);
  const days = useMemo(() => dayPayments(shown, month), [shown, month]);
  const monthPayments = useMemo(() => shown.filter((p) => p.date.slice(0, 7) === month), [shown, month]);
  const grid = useMemo(() => monthGrid(month), [month]);
  const names = useMemo(() => weekdays(language), [language]);
  const period = offset === 0 ? t('One year ahead') : `${monthShort(months[0]!, language)} - ${monthShort(months[11]!, language)}`;
  const none = t('No upcoming payments known: Fidelity gives a pay date and a frequency for the securities that pay');
  const filters = <Pills items={FILTERS} value={filter} label={t('Status')} labelOf={filterName} onChange={save('cal-status')} />;
  const legend = <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" data-cal-legend>{STATUSES.map((s) => <span key={s} className="flex items-center gap-1"><span className={`size-2.5 rounded-sm ${BAR[s]}`} />{statusName(s)}</span>)}</div>;
  return (
    <div data-dividend-calendar>
      <CardRow cols="lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3fr)]" page="cal-top">
      <Card id="cal-stats" title={t('Dividend income')} titleHint={t("Fidelity's estimated annual income of the shown accounts, as a month and as a day; Yet to receive is what the period still has to come, declared and estimated")}>
        {st.annual > 0 ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
            <DivStat name="cal-annual" label={t('Annual income')} value={usd(st.annual)} />
            <DivStat name="cal-monthly" label={t('Monthly')} value={usd(st.monthly)} />
            <DivStat name="cal-daily" label={t('Daily')} value={usd(st.daily)} />
            <DivStat name="cal-yield" label={t('Yield')} value={pct(figures.yield)} />
            <DivStat name="cal-to-receive" label={t('Yet to receive')} value={usd(st.toReceive)} />
          </div>
        ) : <Empty text={t('No dividend-paying positions')} name="cal-stats" />}
      </Card>
      <Card id="cal-year" title={t('Dividend calendar')} titleHint={t('Declared: the payment on the pay date Fidelity gives, with its dividend per share. Estimated: the later payments, that pay date stepped by the frequency, or an amount worked out from the annual income. Received: the dividends of the transactions history. Fidelity gives no payout type (regular or special)')}
        lead={<Stepper name="cal-period" label={period} onStep={(n) => { setOffset((o) => clampOffset(o + n)); setPicked(null); }} canBack={offset > -MAX_OFFSET} canNext={offset < MAX_OFFSET} />}
        tools={filters}>
        {all.length ? (
          <div className="flex flex-col gap-3">
            <MonthBars name="cal-year" bars={bars} />
            {legend}
          </div>
        ) : <Empty text={none} name="cal-year" />}
      </Card>
      </CardRow>
      <div>
      <Card id="cal-month" title={monthLabel(month, language)}
        lead={<Stepper name="cal-month" label={<span className="num">{usd(total(monthPayments))}</span>} onStep={(n) => setPicked(stepMonth(month, n, months))} canBack={stepMonth(month, -1, months) !== month} canNext={stepMonth(month, 1, months) !== month} />}
        tools={<Pills items={VIEWS} value={view} label={t('Show')} labelOf={viewName} onChange={save('cal-view')} />}>
        {view === 'calendar' ? (
          <div className="overflow-x-auto"><div className="min-w-[44rem]" data-cal-grid>
            <div className="grid grid-cols-7 gap-1 pb-1 text-xs text-muted">{names.map((n) => <div key={n} className="px-1">{n}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {grid.flat().map((c) => {
                const d = days.get(c.date);
                return (
                  <div key={c.date} className={`flex min-h-24 min-w-0 flex-col gap-1 rounded-lg border border-slate-100 p-1 dark:border-slate-800 ${c.inMonth ? '' : 'opacity-40'}`} data-day={c.date}>
                    <div className="flex justify-between text-xs"><span className={c.date === today ? 'font-semibold text-brand' : 'text-muted'}>{Number(c.date.slice(8))}</span>{d && <span className="num font-medium">{usd(d.usd)}</span>}</div>
                    {c.inMonth && d?.payments.map((p) => <Tile key={`${p.symbol}${p.status}`} p={p} />)}
                  </div>
                );
              })}
            </div>
          </div></div>
        ) : monthPayments.length ? (
          <table className="w-full whitespace-nowrap text-sm [&_td]:px-2 [&_td]:py-1.5" data-cal-list>
            <thead><tr className="text-left text-xs text-muted"><th className="px-2">{t('Date')}</th><th className="px-2">{t('Asset')}</th><th className="px-2">{t('Status')}</th><th className="px-2 text-right">{t('Amount')}</th><th className="px-2 text-right">{t('Yield')}</th></tr></thead>
            <tbody>
              {monthPayments.map((p) => (
                <tr key={`${p.date}${p.symbol}${p.status}`} className="border-t border-slate-100 dark:border-slate-800" data-row-key={`${p.date}${p.symbol}${p.status}`}>
                  <td className="num">{p.date}</td>
                  <td className="max-w-[18rem]"><div className="flex items-center gap-2"><SymbolBadge symbol={p.symbol} color={`var(--s${slotOf(p.symbol)})`} size="size-5" /><div className="min-w-0"><div className="font-semibold"><TickerButton symbol={p.symbol} /></div><div className="truncate text-xs text-muted">{p.description}</div></div></div></td>
                  <td><span className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${BAR[p.status]}`} />{statusName(p.status)}</span></td>
                  <td className="num text-right">{usd(p.usd)}</td>
                  <td className="num text-right text-muted">{p.rate !== undefined ? pct(p.rate) : '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text={t('No payments in this month')} name="cal-month" />}
      </Card>
      </div>
    </div>
  );
});
