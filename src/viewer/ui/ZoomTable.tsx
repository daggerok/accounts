/// <reference lib="esnext" />
import { useLayoutEffect, useRef } from 'react';
import { GutterScrollbars } from './GutterScrollbars';
import { createRowsMotion, type RowsMotion } from '../app/rows-motion-dom';
import type { Sort, TypedColumn } from '../../shared/typed-columns';
import { NoMatch, TypedHead, type HeadColumn } from './TypedHead';
import { usePhoneOrder } from './usePhoneOrder';
import { useTypedTable } from './useTypedTable';

// The head of the ⤢ tables: the names in the small grey of the cards, the filter inputs under them (TypedHead)
export const ZOOM_HEAD = 'bg-surface text-xs text-muted';
// in the full screen window the table box scrolls itself under the window's head, its head row stays on top
const ZOOM_STICKY = `sticky top-0 z-10 ${ZOOM_HEAD}`;
// The table text lines up with the window's title and ends where its head ends (owner 2026-12-18: the cells' own px-2 or
// px-3 pushed it in from the border): the outer cells lose their outer padding. The box does not
// grow past the window's body (a -mx box made the body scroll 12 px sideways for nothing): its bars are drawn outside
// the card by GutterScrollbars, so they need no room inside
const ZOOM_BOX = 'scroll-fade scrollbar-hidden relative min-h-0 flex-1 overflow-auto [&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0';
const ZOOM_TH = 'px-2 pt-2 pb-1 align-bottom font-medium';
const ZOOM_FILTER_TH = 'min-w-[6.5rem] px-2 pb-2 font-normal';

/**
 * The shell of every ⤢ table of the Summary cards: the box that scrolls sideways, the shared head with sort and filters
 * over `cols` (useTypedTable keeps them while the window is open) and the row that says no row matches the filters.
 * `row` draws one row of a plain table (all rows in one body, the no-match row in it) and is told the columns in the order shown; a table of its own shape (a total
 * on top, a body per symbol or per part) draws its bodies with `body` from the rows left and puts `noMatch` where it
 * belongs. `sort` the sort it opens with. `name` is the table's data attribute (data-movers, data-range-table, ...); `head`, `th` and `filterTh` the
 * head's classes when its cells are padded unlike the others (the dividends table).
 * Rows carry `data-row-key` (a stable id, never a value; a table with a body per symbol puts it on the symbol's first tr):
 * the box glides rows that changed place, fades in new ones and fades out the ones that left (app/rows-motion-dom.ts)
 */
export function ZoomTable<T>({ cols, rows, name, sort = null, pin, className = 'w-full text-sm', head = ZOOM_STICKY, th = ZOOM_TH, filterTh = ZOOM_FILTER_TH, ...draw }: {
  cols: (TypedColumn<T> & HeadColumn)[];
  rows: T[];
  name: string;
  /** the side gutter this box's scrollbar stands in (two lists side by side: the left one left, the right one right) */
  pin?: 'left' | 'right';
  /** the sort it opens with (a header click changes it); none keeps the order the rows came in */
  sort?: Sort | null;
  className?: string;
  head?: string;
  th?: string;
  filterTh?: string;
} & ({ row: (r: T, cols: readonly HeadColumn[]) => React.ReactNode } | { body: (shown: T[], noMatch: React.ReactNode) => React.ReactNode })) {
  const table = useTypedTable(cols, rows, sort);
  const shown = usePhoneOrder(cols);
  const boxRef = useRef<HTMLDivElement>(null);
  const motion = useRef<RowsMotion | null>(null);
  // after every draw: what the rows did since the draw before (the page transition is off in a window, animate.ts)
  useLayoutEffect(() => {
    if (boxRef.current) (motion.current ??= createRowsMotion(boxRef.current)).update();
  });
  useLayoutEffect(() => () => { motion.current?.stop(); motion.current = null; }, []);
  const noMatch = table.rows.length ? null : <tr><NoMatch span={cols.length} /></tr>;
  return (
    // the box takes the room the window leaves (Zoom's body is a flex column) and scrolls both ways; in a box of its own
    // height (two lists side by side) it is as tall as the table and the window's body scrolls instead
    <>
    <GutterScrollbars box={boxRef} pin={pin} />
    <div ref={boxRef} className={ZOOM_BOX} data-zoom-table>
      <table className={`pin-first ${className}`} {...{ [`data-${name}`]: true }}>
        <TypedHead cols={shown} control={table.control} className={head} th={th} filterTh={filterTh} />
        {'row' in draw ? <tbody>{table.rows.map((r) => draw.row(r, shown))}{noMatch}</tbody> : draw.body(table.rows, noMatch)}
      </table>
    </div>
    </>
  );
}
