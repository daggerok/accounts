/// <reference lib="esnext" />

// Cards of one row are one height (owner 2026-12-21: "Yield and Dividends also must have same high", Dividend calendar
// and Growth analytics the same): the grid stretches every slot to the tallest card of its row and Card fills its slot
// (flex-1), so the shorter card grows to the row. The one place for it: a page with 2+ cards side by side uses CardRow,
// never its own grid with items-start. `cols` is the Tailwind grid-template of the wide screens
// one column on a phone is as wide as the page, never as its widest content: a table scrolls in its own box
const GRID_CLASS = 'grid grid-cols-[minmax(0,1fr)] gap-x-4 lg:gap-x-6';
export const ROW_CLASS = `${GRID_CLASS} items-stretch`;
// `ownHeight`: each card as tall as its content instead (owner 2026-12-22, Categories: the donut card does not grow with
// the table beside it)
// `page`: the page's own data attribute (data-div-analytics, ...), kept so tests and tools find the page
export function CardRow({ cols, page, pageValue = '', className = '', ownHeight = false, children }: { cols: string; page: string; pageValue?: string; className?: string; ownHeight?: boolean; children: React.ReactNode }) {
  return <div className={`${ownHeight ? `${GRID_CLASS} items-start` : ROW_CLASS} ${cols} ${className}`.trim()} data-card-row={page} {...{ [`data-${page}`]: pageValue }}>{children}</div>;
}

/**
 * On the root of every page: takes the room under its last card back (each Card has one gutter of padding below it), so the
 * page ends on that card and what comes next keeps its own gutter: 24 px to the next part of the one page or to the bottom of the
 * window (16 on a phone), not twice that (owner 2026-12-21)
 */
export const PAGE_END = '-mb-4 lg:-mb-6';
