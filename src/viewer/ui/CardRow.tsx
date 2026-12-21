/// <reference lib="esnext" />

// Cards of one row are one height (owner 2026-12-21: "Yield and Dividends also must have same high", Dividend calendar
// and Growth analytics the same): the grid stretches every slot to the tallest card of its row and Card fills its slot
// (flex-1), so the shorter card grows to the row. The one place for it: a page with 2+ cards side by side uses CardRow,
// never its own grid with items-start. `cols` is the Tailwind grid-template of the wide screens
export const ROW_CLASS = 'grid items-stretch gap-x-4 lg:gap-x-6';
// `page`: the page's own data attribute (data-div-analytics, ...), kept so tests and tools find the page
export function CardRow({ cols, page, pageValue = '', className = '', children }: { cols: string; page: string; pageValue?: string; className?: string; children: React.ReactNode }) {
  return <div className={`${ROW_CLASS} ${cols} ${className}`.trim()} data-card-row={page} {...{ [`data-${page}`]: pageValue }}>{children}</div>;
}
