/// <reference lib="esnext" />
import { usePulse } from './usePulse';
import { pulseKey } from '../app/pulse';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { adpTotals, type AdpStore, type AdpTxn } from '../../shared/adp/mykplan';
import type { TypedColumn } from '../../shared/typed-columns';
import { choicesOf } from '../../shared/choice-filter';
import { adpShown, type AdpSourceChip } from '../app/adp-sources';
import { ACTIVITY_PAGE, ACTIVITY_PERIODS, inPeriod, nextPage } from '../app/activity';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { Pills } from './Pills';
import { NoMatch, TypedHead, type HeadColumn } from './TypedHead';
import { ZOOM_HEAD } from './ZoomTable';
import { qty, siteDate, usd } from './format';
import { useFill } from './useFill';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useStore } from './useStore';
import { useTypedTable } from './useTypedTable';

// The ADP 401k history (owner 2026-11-30: "ADP Activity", every transaction since the beginning), from the sheet's
// adp_mykplan_transactions: one line a row of mykplan's history, the same table as Fidelity Activity (sort, filters,
// pick lists, periods, drawn a part at a time); the totals follow the filters
type Row = AdpTxn & { id: string };
const SOURCE_NAME = (): Record<string, string> => ({ roth: t('Roth'), pretax: t('Pre-tax'), match: t('Employer match'), nec: t('Employer non-elective'), '': '' });
const KIND_NAME = (): Record<string, string> => ({ contribution: t('Contribution'), dividend: t('Dividends and earnings'), transferIn: t('Transfer in'), transferOut: t('Transfer out'), fee: t('Fee'), withdrawal: t('Withdrawal'), other: t('Other') });
const COLS = (rows: Row[]): (TypedColumn<Row> & HeadColumn)[] => {
  const src = SOURCE_NAME();
  const kind = KIND_NAME();
  const kindText = (r: Row) => kind[r.kind] ?? r.type;
  const sourceText = (r: Row) => src[r.source] ?? r.source;
  return [
    { key: 'date', label: t('Date'), text: (r) => siteDate(r.date) },
    { key: 'payDate', label: t('Paycheck'), hint: t('The paycheck a contribution came from; empty for other rows'), text: (r) => (r.payDate ? siteDate(r.payDate) : '') },
    { key: 'kind', label: t('Type'), hint: t("The kind of the row; the site's own words are in its tooltip"), text: kindText, choices: choicesOf(rows, kindText) },
    { key: 'source', label: t('Source'), hint: t('Where a contribution came from: Roth or pre-tax from your pay, or the employer'), text: sourceText, choices: choicesOf(rows, sourceText) },
    { key: 'fund', label: t('Fund'), text: (r) => r.fund, choices: choicesOf(rows, (r) => r.fund) },
    { key: 'quantity', label: t('Units'), hint: t('Units of the fund bought (minus: sold)'), text: (r) => qty(r.quantity), value: (r) => r.quantity },
    { key: 'price', label: t('Price'), hint: t('The price of one unit that day'), text: (r) => usd(r.price), value: (r) => r.price },
    { key: 'net', label: t('Amount'), text: (r) => usd(r.net), value: (r) => r.net },
  ];
};
const RIGHT = ['quantity', 'price', 'net'];
const CARD_PAD = 22;

export const AdpActivity = memo(function AdpActivity({ store, hidden, today }: { store: AdpStore; hidden: readonly AdpSourceChip[]; today: string }) {
  const pr = useStore(prefs);
  const phone = useMedia(PHONE_QUERY);
  const box = useRef<HTMLDivElement>(null);
  const { fill } = useFill(box, undefined, 240, true);
  // the newest first, as on Fidelity Activity
  // the rows of the money sources chosen in the navbar (app/adp-sources.ts)
  const all = useMemo(() => adpShown(store.rows.map((r, i): Row => ({ ...r, id: `${r.date}|${i}` })), hidden).reverse(), [store, hidden]);
  const rows = useMemo(() => inPeriod(all, pr.adpActivityPeriod, today), [all, pr.adpActivityPeriod, today]);
  const cols = useMemo(() => COLS(rows), [rows]);
  const table = useTypedTable(cols, rows);
  const [drawn, setDrawn] = useState(ACTIVITY_PAGE);
  const found = table.rows.length;
  const key = `${hidden.join()}|${pr.adpActivityPeriod}|${JSON.stringify(table.control.filters)}|${table.control.sort?.key ?? ''}|${table.control.sort?.dir ?? ''}`;
  useEffect(() => { setDrawn(ACTIVITY_PAGE); box.current?.scrollTo?.({ top: 0 }); }, [key]);
  const more = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) setDrawn((n) => nextPage(n, found)); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [found, drawn < found]);
  const totals = useMemo(() => adpTotals(table.rows), [table.rows]);
  // the box glows when a new 401k read brought new rows (app/pulse.ts)
  const glowing = usePulse({ key: pulseKey(store.rows.length, store.through), version: store.at, site: 'adp' }, t('ADP Activity'));
  const cell = (k: string) => `px-2 py-1.5 ${RIGHT.indexOf(k) >= 0 ? 'num text-right' : 'text-left'}`;
  const kind = KIND_NAME();
  const src = SOURCE_NAME();
  return (
    <section className="card flex min-h-0 flex-col gap-3" data-adp-activity data-pulse={glowing ? 'on' : undefined}>
      <div className="card-head flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--brand)' }}>{t('401k history')}</h2>
        {/* the totals on the title's line, between the title and the periods (owner 2026-11-30) */}
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm" data-adp-totals>
          <span><span className="text-slate-500 dark:text-slate-400">{t('My contributions')}</span> <span className="num font-semibold">{usd(totals.mine)}</span></span>
          <span><span className="text-slate-500 dark:text-slate-400">{t('Employer')}</span> <span className="num font-semibold">{usd(totals.employer)}</span></span>
          <span><span className="text-slate-500 dark:text-slate-400">{t('Dividends and earnings')}</span> <span className="num font-semibold">{usd(totals.dividends)}</span></span>
          <span className="text-xs text-slate-500 dark:text-slate-400">{t('{n} rows', { n: found })} · {t('newest row {day}', { day: siteDate(store.rows[store.rows.length - 1]?.date ?? store.through) })}</span>
        </div>
        <span className="card-tools -my-1 ml-auto flex items-center gap-2">
          <Pills items={ACTIVITY_PERIODS} value={pr.adpActivityPeriod} label={t('Activity of the last')} labelOf={(p) => (p === 'All' ? t('All') : p)} className="justify-end"
            onChange={(p) => animate(() => setPrefs({ adpActivityPeriod: p }))} />
        </span>
      </div>
      <div ref={box} className="-mx-2 min-h-0 overflow-auto" style={{ maxHeight: phone || fill === null ? undefined : fill - CARD_PAD }}>
        <table className="w-full text-sm" data-adp-table>
          <TypedHead cols={cols} control={table.control} className={`${ZOOM_HEAD} sticky top-0 z-[1]`} th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[6.5rem] px-2 pb-2 font-normal" />
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {table.rows.slice(0, drawn).map((r) => (
              <tr key={r.id} data-kind={r.kind}>
                <td className={`${cell('date')} whitespace-nowrap`}>{siteDate(r.date)}</td>
                <td className={`${cell('payDate')} whitespace-nowrap`}>{r.payDate ? siteDate(r.payDate) : ''}</td>
                <td className={`${cell('kind')} whitespace-nowrap`} title={r.type}>{kind[r.kind] ?? r.type}</td>
                <td className={`${cell('source')} whitespace-nowrap`}>{src[r.source] ?? r.source}</td>
                <td className={cell('fund')}>{r.fund}</td>
                <td className={cell('quantity')}>{qty(r.quantity)}</td>
                <td className={cell('price')}>{usd(r.price)}</td>
                <td className={`${cell('net')} ${r.net >= 0 ? 'text-[var(--gain)]' : 'text-[var(--loss)]'}`}>{r.net >= 0 ? '+' : ''}{usd(r.net)}</td>
              </tr>
            ))}
            {drawn < found && <tr ref={more} data-more><td colSpan={cols.length} className="px-2 py-2 text-center text-xs text-slate-500 dark:text-slate-400">{t('{n} of {total} shown, more as you scroll', { n: drawn, total: found })}</td></tr>}
            {found === 0 && <tr><NoMatch span={cols.length} /></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
});
