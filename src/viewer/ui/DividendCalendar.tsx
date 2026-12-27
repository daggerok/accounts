/// <reference lib="esnext" />
import { useMemo, useState } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { addDays } from '../../shared/dates';
import type { TxnStore } from '../../shared/transactions';
import { pickTab } from '../app/alloc-tab';
import { positionsIn } from '../app/derive';
import { yieldFigures } from '../app/div-analytics';
import { MAX_OFFSET, STATUSES, ALL, byPayout, byStatus, calendarPayments, clampOffset, earliestOffset, exOnly, dayPayments, exDates, frequencyChoices, monthGrid, monthSums, monthStart, openMonth, stats, stepMonth, total, typeChoices, yearMonths, type CalPayment, type ExDate, type Status } from '../app/dividend-calendar';
import { dividendHistory } from '../app/data';
import { REGULAR } from '../app/payout-type';
import { pct, siteDate, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { BAR, EDGE, EX_MARK, frequencyName, payTip, statusName, typeName } from './calendarLook';
import { Card } from './Card';
import { CardRow, PAGE_END } from './CardRow';
import { CompactMonth } from './CompactMonth';
import { DataTable, type DataColumn } from './DataTable';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { ExList } from './ExList';
import { MonthBars } from './MonthBars';
import { FilteredLine, PayoutFilters, pickNames } from './PayoutFilters';
import { Pills } from './Pills';
import { Stepper } from './Stepper';
import { TickerButton } from './TickerButton';
import { PHONE_QUERY, useMedia } from './useMedia';
import { usePrefs, useStore } from './useStore';
import { useTypedTable } from './useTypedTable';
import { memoWords, useMemoWords } from './memoWords';

// The Dividend calendar page (owner 2026-12-21, after Snowball): a year of dividends by month, split by status, and a
// month as a calendar or a list. Everything comes from app/dividend-calendar.ts, which uses only what the app already
// has (the positions of the shown accounts and the transactions history); the component draws and keeps the choices
const VIEWS = ['calendar', 'list'] as const;
type View = (typeof VIEWS)[number];
const FILTERS = ['all', ...STATUSES] as const;
type Filter = (typeof FILTERS)[number];
const viewName = (v: View): string => (v === 'calendar' ? t('Calendar') : t('List'));
const filterName = (f: Filter): string => (f === 'all' ? t('All') : statusName(f));
const LEGEND = (): { key: string; swatch: string; name: string }[] => [...STATUSES.map((s) => ({ key: s, swatch: BAR[s], name: statusName(s) })), { key: 'ex', swatch: EX_MARK, name: t('Ex-date') }];
const exTip = (e: ExDate): string => [e.description || e.symbol, `${t('Ex-date')}: ${siteDate(e.date)}`, e.payDate ? `${t('Pay date')}: ${siteDate(e.payDate)}` : '', e.payout !== undefined ? `${t('Payout')}: ${usd(e.payout)}` : ''].filter(Boolean).join('\n');
const monthLabel = (month: string, l: string): string => new Intl.DateTimeFormat(l, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const monthShort = (month: string, l: string): string => new Intl.DateTimeFormat(l, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const weekdays = (l: string): string[] => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(l, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 20 + i))));

const LIST_COLS = (): DataColumn<CalPayment>[] => [
  { key: 'date', label: t('Date'), text: (p) => p.date, className: 'num' },
  { key: 'exDate', label: t('Ex-date'), text: (p) => p.exDate ?? '--', className: 'num text-muted' },
  { key: 'asset', label: t('Asset'), text: (p) => `${p.symbol} ${p.description}`.trim(), className: 'max-w-[18rem]', cell: (p) => <><div className="font-semibold"><TickerButton symbol={p.symbol} /></div><div className="truncate text-xs text-muted">{p.description}</div></> },
  { key: 'status', label: t('Status'), text: (p) => statusName(p.status), allowed: ['string'], cell: (p) => <span className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${BAR[p.status]}`} />{statusName(p.status)}</span> },
  { key: 'type', label: t('Type'), text: (p) => typeName(p.type), allowed: ['string'], cell: (p) => <span title={payTip(p)}>{typeName(p.type)}</span> },
  { key: 'frequency', label: t('Frequency'), text: (p) => frequencyName(p.frequency), allowed: ['string'] },
  { key: 'amount', label: t('Amount'), text: (p) => usd(p.usd), value: (p) => p.usd, right: true },
  { key: 'yield', label: t('Yield'), text: (p) => pct(p.rate), value: (p) => p.rate, right: true, className: 'text-muted' },
];
/** the payments of the month as the app's table */
function PaymentList({ rows }: { rows: CalPayment[] }) {
  const language = useStore(lang);
  const cols = useMemoWords(() => LIST_COLS(), [language]);
  return <DataTable name="cal-list" cols={cols} table={useTypedTable(cols, rows, null, 'calendar')} keyOf={(p) => `${p.date}${p.symbol}${p.status}${p.type}`} />;
}

/** the ticker and the name on top of a tile of a day */
function TileHead({ symbol, description }: { symbol: string; description: string }) {
  return (
    <>
      <div className="font-semibold"><TickerButton symbol={symbol} logo="small" className="ticker-fit" /></div>
      {description && <div className="truncate text-muted">{description}</div>}
    </>
  );
}
const TILE = 'flex min-w-0 flex-col gap-0.5 rounded-md px-1.5 py-1 text-[0.65rem]';

function ExTile({ e }: { e: ExDate }) {
  return (
    <div className={`${TILE} ${EX_MARK}`} title={exTip(e)} data-ex={e.symbol}>
      <TileHead symbol={e.symbol} description={e.description} />
      <div className="font-medium text-brand">{t('Ex-date')}</div>
    </div>
  );
}

function Tile({ p }: { p: CalPayment }) {
  return (
    <div className={`${TILE} border-l-2 bg-slate-100 dark:bg-slate-800 ${EDGE[p.status]}`} title={payTip(p)} data-tile={p.symbol} data-status={p.status} data-type={p.type}>
      <TileHead symbol={p.symbol} description={p.description} />
      {p.type && p.type !== REGULAR && <div className="font-semibold text-brand">{typeName(p.type)}</div>}
      <div className="num flex justify-between gap-1"><span>{usd(p.usd)}</span>{p.rate !== undefined && <span className="text-muted">{pct(p.rate)}</span>}</div>
    </div>
  );
}

export const DividendCalendar = memoWords(function DividendCalendar({ ds, accounts, store, today }: { ds: Dataset; accounts: Account[]; store: TxnStore | null; today: string }) {
  const language = useStore(lang);
  const phone = useMedia(PHONE_QUERY);
  const pr = usePrefs('allocTab');
  const save = (key: string) => (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [key]: v } }));
  const view = pickTab(VIEWS, pr.allocTab['cal-view']) as View;
  const filter = pickTab(FILTERS, pr.allocTab['cal-status']) as Filter;
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const numbers = useMemo(() => new Set(accounts.map((a) => a.number)), [accounts]);
  const min = useMemo(() => earliestOffset(store?.rows ?? [], numbers, today), [store, numbers, today]);
  const months = useMemo(() => yearMonths(today, offset), [today, offset]);
  const month = picked && months.includes(picked) ? picked : openMonth(today, months);
  const history = useStore(dividendHistory)?.symbols;
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const from = `${months[0]}-01`;
  const to = addDays(monthStart(`${months[11]}-01`, 1), -1);
  const all = useMemo(() => calendarPayments(ps, store?.rows ?? [], numbers, today, from, to, history), [ps, store, numbers, today, from, to, history]);
  // the saved choice counts also when the period has no payment of it: then nothing is shown and the line says why
  const type = pr.allocTab['cal-type'] || ALL;
  const frequency = pr.allocTab['cal-frequency'] || ALL;
  const types = useMemo(() => typeChoices(all, type), [all, type]);
  const frequencies = useMemo(() => frequencyChoices(all, frequency), [all, frequency]);
  const chosen = useMemo(() => byPayout(all, type, frequency), [all, type, frequency]);
  const shown = useMemo(() => byStatus(chosen, filter), [chosen, filter]);
  const sums = useMemo(() => monthSums(shown, months), [shown, months]);
  const bars = useMemo(() => sums.map((s) => ({ month: s.month, usd: s.usd, parts: STATUSES.map((k) => ({ key: k, usd: s[k], className: BAR[k] })) })), [sums]);
  // the annual income is an estimate per position: it follows Frequency, but no type splits it
  const figures = useMemo(() => yieldFigures(frequency === ALL ? ps : byPayout(ps.map((p) => ({ p, type: '', frequency: p.paymentFrequency ?? '' })), ALL, frequency).map((x) => x.p)), [ps, frequency]);
  const st = useMemo(() => stats(figures.income, chosen), [figures, chosen]);
  const days = useMemo(() => dayPayments(shown, month), [shown, month]);
  const monthPayments = useMemo(() => shown.filter((p) => p.date.slice(0, 7) === month), [shown, month]);
  const grid = useMemo(() => monthGrid(month), [month]);
  // ex dates are no status of a payment, so the Status pills leave them; Type and Frequency are theirs too
  const exs = useMemo(() => byPayout(exDates(ps, from, to, history), type, frequency), [ps, from, to, history, type, frequency]);
  const exByDay = useMemo(() => exs.reduce((by, e) => by.set(e.date, [...(by.get(e.date) ?? []), e]), new Map<string, ExDate[]>()), [exs]);
  const listEx = useMemo(() => exOnly(exs, monthPayments, month), [exs, monthPayments, month]);
  const step = (n: number) => { const next = stepMonth(month, n, today, offset, min); setOffset(next.offset); setPicked(next.month); };
  const names = useMemo(() => weekdays(language), [language]);
  const period = offset === 0 ? t('One year ahead') : `${monthShort(months[0]!, language)} - ${monthShort(months[11]!, language)}`;
  const none = t('No upcoming payments known: Fidelity gives a pay date and a frequency for the securities that pay');
  const filters = <Pills items={FILTERS} value={filter} label={t('Status')} labelOf={filterName} onChange={save('cal-status')} />;
  const picks = pickNames(filter === 'all' ? null : filterName(filter), type, frequency);
  const clear = () => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, 'cal-status': 'all', 'cal-type': ALL, 'cal-frequency': ALL } }));
  const legend = <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" data-cal-legend>{LEGEND().map((l) => <span key={l.key} className="flex items-center gap-1"><span className={`size-2.5 rounded-sm ${l.swatch}`} />{l.name}</span>)}</div>;
  return (
    <div className={PAGE_END} data-dividend-calendar>
      <CardRow cols="lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3fr)]" page="cal-top">
      <Card id="cal-stats" title={t('Dividend income')} titleHint={t("Fidelity's estimated annual income of the shown accounts, as a month and as a day; Yet to receive is what the period still has to come, declared and estimated. The Frequency filter counts here too; Type changes only Yet to receive, because the annual income is not split by type")}>
        {st.annual > 0 || picks.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
            <DivStat name="cal-annual" label={t('Annual income')} value={usd(st.annual)} />
            <DivStat name="cal-monthly" label={t('Monthly')} value={usd(st.monthly)} />
            <DivStat name="cal-daily" label={t('Daily')} value={usd(st.daily)} />
            <DivStat name="cal-yield" label={t('Yield')} value={pct(figures.yield)} />
            <DivStat name="cal-to-receive" label={t('Yet to receive')} value={usd(st.toReceive)} />
          </div>
        ) : <Empty text={t('No dividend-paying positions')} name="cal-stats" />}
      </Card>
      <Card id="cal-year" title={t('Dividend calendar')} titleHint={t("Declared: the payment on the pay date Fidelity gives, with its dividend per share. Estimated: the later payments, that pay date stepped by the frequency, or an amount worked out from the annual income. Received: the dividends of the transactions history. Ex-date (dashed frame): the ex-dividend date Fidelity gives, never stepped to later payments, not counted in any sum and not filtered by Status. Type and Frequency filter the whole page: the bars, the month, the list, the ex-dates and Yet to receive; the type comes from Fidelity's dividend history, a payment it does not list is Unknown")}
        lead={<Stepper name="cal-period" label={period} onStep={(n) => { setOffset((o) => clampOffset(o + n, min)); setPicked(null); }} canBack={offset > min} canNext={offset < MAX_OFFSET} />}
        tools={filters}>
        <div className="mb-3 flex flex-col gap-2">
          <PayoutFilters types={types} type={type} onType={save('cal-type')} frequencies={frequencies} frequency={frequency} onFrequency={save('cal-frequency')} />
          <FilteredLine name="year" picks={picks} shown={shown.length} of={all.length} onClear={clear} />
        </div>
        {all.length ? (
          <div className="flex flex-col gap-3">
            <MonthBars name="cal-year" bars={bars} />
            {legend}
          </div>
        ) : <Empty text={none} name="cal-year" />}
      </Card>
      </CardRow>
      <div>
      <Card id="cal-month" titleHint={t('One month of the calendar: as days with a tile per payment and a dashed tile per ex-date, or as a list. The arrows step the month, back to the first dividend of the history; past months show only what was received')} title={monthLabel(month, language)}
        lead={<Stepper name="cal-month" label={<span className="num">{usd(total(monthPayments))}</span>} onStep={step} canBack={stepMonth(month, -1, today, offset, min).month !== month} canNext={stepMonth(month, 1, today, offset, min).month !== month} />}
        tools={<Pills items={VIEWS} value={view} label={t('Show')} labelOf={viewName} onChange={save('cal-view')} />}>
        {picks.length > 0 && <FilteredLine name="month" picks={picks} shown={monthPayments.length} of={all.filter((p) => p.date.slice(0, 7) === month).length} onClear={clear} />}
        {view === 'calendar' && phone ? (
          <CompactMonth key={month} month={month} today={today} grid={grid} names={names} days={days} exByDay={exByDay} />
        ) : view === 'calendar' ? (
          <div className="overflow-x-auto"><div className="min-w-[44rem]" data-cal-grid>
            <div className="grid grid-cols-7 gap-1 pb-1 text-xs text-muted">{names.map((n) => <div key={n} className="px-1">{n}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {grid.flat().map((c) => {
                const d = days.get(c.date);
                return (
                  <div key={c.date} className={`flex min-h-24 min-w-0 flex-col gap-1 rounded-lg border border-slate-100 p-1 dark:border-slate-800 ${c.inMonth ? '' : 'opacity-40'}`} data-day={c.date}>
                    <div className="flex justify-between text-xs"><span className={c.date === today ? 'font-semibold text-brand' : 'text-muted'}>{Number(c.date.slice(8))}</span>{d && <span className="num font-medium">{usd(d.usd)}</span>}</div>
                    {c.inMonth && exByDay.get(c.date)?.map((e) => <ExTile key={e.symbol} e={e} />)}
                    {c.inMonth && d?.payments.map((p) => <Tile key={`${p.symbol}${p.status}${p.type}`} p={p} />)}
                  </div>
                );
              })}
            </div>
          </div></div>
        ) : (
          <>
            {monthPayments.length ? <PaymentList rows={monthPayments} /> : !listEx.length && <Empty text={t('No payments in this month')} name="cal-month" />}
            {listEx.length > 0 && <ExList rows={listEx} />}
          </>
        )}
      </Card>
      </div>
    </div>
  );
});
