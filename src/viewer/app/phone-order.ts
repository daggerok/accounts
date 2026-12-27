/// <reference lib="esnext" />
// The order of a table's columns on a phone (owner 2026-12-27: the first screen shows the name and the number the page is
// opened for, all other columns stay behind a swipe). A table names its number with `main` on the column; it only changes
// how the columns are drawn: the sort, the filters, the saved choices and the exports keep the table's own order
/** the first column, then the main one, then the rest in their own order; the same list when nothing has to move */
export function phoneOrder<C extends { main?: boolean }>(cols: C[]): C[] {
  const at = cols.findIndex((c) => c.main);
  return at < 2 ? cols : [cols[0]!, cols[at]!, ...cols.filter((_, i) => i !== 0 && i !== at)];
}
