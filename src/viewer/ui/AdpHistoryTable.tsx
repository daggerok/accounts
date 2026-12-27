/// <reference lib="esnext" />
import { rightCols } from '../app/head-align';
import { useRef, type ReactNode, type RefObject } from 'react';
import type { AdpRow } from '../app/adp-sources';
import type { TypedColumn } from '../../shared/typed-columns';
import { choicesOf } from '../../shared/choice-filter';
import { MoreRow, useGrowingRows } from './useGrowingRows';
import { t } from '../app/i18n';
import { NoMatch, TypedHead, type HeadColumn } from './TypedHead';
import { ZOOM_HEAD } from './ZoomTable';
import { qty, siteDate, usd } from '../app/format';
import { useTypedTable } from './useTypedTable';
import { GutterScrollbars } from './GutterScrollbars';
import { useMemoWords } from './memoWords';

const RIGHT = ['quantity', 'price', 'net'];
/**
 * The table of the ADP 401k history, one line a row of mykplan's history (owner 2026-11-30: "ADP Activity", every
 * transaction since the beginning): sort, filters and pick lists, drawn a part at a time as it scrolls. Used by the ADP
 * Activity page and by the full view of the Contributions card (owner 2026-12-02: "looks like we already have everything
 * in ADP activity for that"). `rows` come in the order to show (the newest first); `head` draws what stands above the
 * table from the rows the filters leave (the totals); `resetKey` scrolls back up and draws the first part again
 */
const SOURCE_NAME = (): Record<string, string> => ({ roth: t('Roth'), pretax: t('Pre-tax'), match: t('Employer match'), nec: t('Employer non-elective'), '': '' });
const KIND_NAME = (): Record<string, string> => ({ contribution: t('Contribution'), dividend: t('Dividends and earnings'), transferIn: t('Transfer in'), transferOut: t('Transfer out'), fee: t('Fee'), withdrawal: t('Withdrawal'), other: t('Other') });
export const COLS = (rows: AdpRow[]): (TypedColumn<AdpRow> & HeadColumn)[] => {
  const src = SOURCE_NAME();
  const kind = KIND_NAME();
  const kindText = (r: AdpRow) => kind[r.kind] ?? r.type;
  const sourceText = (r: AdpRow) => src[r.source] ?? r.source;
  return rightCols(RIGHT, [
    { key: 'date', label: t('Date'), hint: t('The day of the row in the 401k history of mykplan'), text: (r) => siteDate(r.date) },
    { key: 'payDate', label: t('Paycheck'), hint: t('The paycheck a contribution came from; empty for other rows'), text: (r) => (r.payDate ? siteDate(r.payDate) : '') },
    { key: 'kind', label: t('Type'), hint: t("The kind of the row; the site's own words are in its tooltip"), text: kindText, choices: choicesOf(rows, kindText) },
    { key: 'source', label: t('Source'), hint: t('Where a contribution came from: Roth or pre-tax from your pay, or the employer'), text: sourceText, choices: choicesOf(rows, sourceText) },
    { key: 'fund', label: t('Fund'), hint: t('The fund of the plan the row bought or sold'), text: (r) => r.fund, choices: choicesOf(rows, (r) => r.fund) },
    { key: 'quantity', label: t('Units'), hint: t('Units of the fund the row bought (minus: sold), as mykplan gives them'), text: (r) => qty(r.quantity), value: (r) => r.quantity },
    { key: 'price', label: t('Price'), hint: t('The price of one unit that day'), text: (r) => usd(r.price), value: (r) => r.price },
    { key: 'net', label: t('Amount'), hint: t('The dollars of the row as mykplan gives them; minus: money out of the fund'), text: (r) => usd(r.net), value: (r) => r.net },
  ]);
};

// in a ⤢ window (no `box`) the text lines up with the window's title like every ZoomTable, and the box stays inside the
// window's body: a negative margin made the body scroll sideways for nothing
const WINDOW_EDGES = '[&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0';
export function AdpHistoryTable({ rows, resetKey, head, box, maxHeight, name = 'adp-table' }: { rows: AdpRow[]; resetKey: string; head?: (shown: AdpRow[]) => ReactNode; box?: RefObject<HTMLDivElement | null>; maxHeight?: number; name?: string }) {
  const own = useRef<HTMLDivElement>(null);
  const scroller = box ?? own;
  const cols = useMemoWords(() => COLS(rows), [rows]);
  const table = useTypedTable(cols, rows);
  const found = table.rows.length;
  const key = `${resetKey}|${JSON.stringify(table.control.filters)}|${table.control.sort?.key ?? ''}|${table.control.sort?.dir ?? ''}`;
  const { drawn, more } = useGrowingRows(found, key, scroller);
  const cell = (k: string) => `px-2 py-1.5 ${RIGHT.indexOf(k) >= 0 ? 'num text-right' : 'text-left'}`;
  const kind = KIND_NAME();
  const src = SOURCE_NAME();
  return (
    <>
      {head?.(table.rows)}
      <GutterScrollbars box={scroller} />
      <div ref={scroller} className={`scroll-fade scrollbar-hidden min-h-0 overflow-auto ${box ? '-mx-2' : WINDOW_EDGES}`} style={{ maxHeight }}>
        <table className="pin-first w-full text-sm" {...{ [`data-${name}`]: true }}>
          <TypedHead cols={cols} guide="adpActivity" control={table.control} className={`${ZOOM_HEAD} sticky top-0 z-10`} th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[6.5rem] px-2 pb-2 font-normal" />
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
                <td className={`${cell('net')} ${r.net >= 0 ? 'text-gain' : 'text-loss'}`}>{r.net >= 0 ? '+' : ''}{usd(r.net)}</td>
              </tr>
            ))}
            {drawn < found && <MoreRow rowRef={more} cols={cols.length} drawn={drawn} total={found} />}
            {found === 0 && <tr><NoMatch span={cols.length} /></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
