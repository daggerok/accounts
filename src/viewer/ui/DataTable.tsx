/// <reference lib="esnext" />
import { Fragment } from 'react';
import type { TypedColumn } from '../../shared/typed-columns';
import { FoldRow } from './FoldRow';
import { NoMatch, TypedHead, type HeadColumn, type TableControl } from './TypedHead';
import { usePhoneOrder } from './usePhoneOrder';
import { ZOOM_HEAD } from './ZoomTable';
import { watchScrollFade } from '../app/scroll-fade';

// The table of a list of rows in a card (owner 2026-12-22: "we should always use our table with filters and so on
// everywhere where we have tables"): the shared head of Positions, Closed and Watchlist (sort by a click, a filter box and
// the type badge under every name, the quick lists), one line a row, a line when nothing matches. A column gives its text
// and value (what sorts and filters) and, when the cell shows more than its text, `cell`. The caller keeps the state with
// useTypedTable, so it can count the rows and draw a part of them (`shown`). `fold`: the details a row slides open (ui/FoldRow.tsx)
// `total`: a last row for all of them, drawn by the same columns, out of the sort and the filters
export type DataColumn<T> = TypedColumn<T> & HeadColumn & { cell?: (row: T) => React.ReactNode; /** a number: right aligned */ right?: boolean; className?: string };

export function DataTable<T>({ name, cols: own, table, shown = table.rows, keyOf, onRow, fold, total, className = 'text-sm' }: {
  name: string;
  cols: DataColumn<T>[];
  table: { rows: T[]; control: TableControl };
  shown?: T[];
  keyOf: (row: T) => string;
  onRow?: (row: T) => void;
  fold?: { open: string | null; of: (row: T) => React.ReactNode };
  total?: T;
  className?: string;
}) {
  const cols = usePhoneOrder(own);
  const cells = (r: T) => cols.map((c) => <td key={c.key} className={`px-2 py-1.5 ${c.right ? 'num text-right' : ''} ${c.className ?? ''}`}>{c.cell ? c.cell(r) : c.text(r)}</td>);
  return (
    <div ref={watchScrollFade} className="scroll-fade -mx-2 overflow-x-auto">
      <table className={`pin-first w-full whitespace-nowrap ${className}`} {...{ [`data-${name}`]: true }}>
        <TypedHead cols={cols} control={table.control} className={ZOOM_HEAD} th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[6.5rem] px-2 pb-2 font-normal" />
        <tbody>
          {shown.map((r) => {
            const key = keyOf(r);
            return (
              <Fragment key={key}>
                <tr data-row-key={key} className={`border-t border-slate-100 dark:border-slate-800 ${onRow ? 'row-hover cursor-pointer' : ''}`} onClick={onRow && (() => onRow(r))} aria-expanded={fold && fold.open === key}>
                  {cells(r)}
                </tr>
                {fold && <FoldRow id={key} open={fold.open === key} cols={cols.length}>{() => fold.of(r)}</FoldRow>}
              </Fragment>
            );
          })}
          {table.rows.length === 0 && <tr><NoMatch span={cols.length} /></tr>}
          {total && <tr className="border-t border-slate-200 font-semibold dark:border-slate-700" data-table-total>{cells(total)}</tr>}
        </tbody>
      </table>
    </div>
  );
}
