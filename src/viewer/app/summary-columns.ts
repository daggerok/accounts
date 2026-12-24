// Which Summary cards stand in which column. The place of a card comes from its id and the number of columns only, never
// from a height: CSS multi-column balances by the heights of the cards, so a shorter Upcoming card (Earnings, no dates)
// moved the other cards between columns (owner 2026-12-21: "we change completly layout! it must not be changed at all!";
// PR 796 tried break-after-column and failed).
// 3 columns: the left ends after movers, the middle after dividends, the right takes the rest; 2 columns: the left ends
// after dividends; 1 column: everything in the order of the page. A card that is not shown leaves its place to nobody.
export type ColumnCount = 1 | 2 | 3;

export type ColumnEnds = Record<ColumnCount, string[]>;
export const COLUMN_ENDS: ColumnEnds = { 1: [], 2: ['dividends'], 3: ['movers', 'dividends'] };
/**
 * the Taxes cards, placed the same way (owner 2026-12-21: columns must not jump when the tax year is switched): the left
 * ends after Room, which stands under the tax added (owner 2026-12-24), the middle after Income and the right holds the pay;
 * without the pay (`pay`: the Work leaf is shown) Income is the right one, so no column is empty. In two columns the left
 * ends after Realized gains
 */
export const taxColumnEnds = (pay: boolean): ColumnEnds => ({ 1: [], 2: ['realized'], 3: pay ? ['room', 'income'] : ['room', 'realized'] });

// `ids`: the cards shown, in the order of the page; the result has `count` columns (an empty one when nothing falls in it)
export function summaryColumns(ids: string[], count: ColumnCount, columnEnds: ColumnEnds = COLUMN_ENDS): string[][] {
  const ends = columnEnds[count];
  const out: string[][] = [[]];
  for (const id of ids) {
    out[out.length - 1].push(id);
    if (ends.some((x) => x === id) && out.length <= ends.length) out.push([]);
  }
  while (out.length < count) out.push([]);
  return out;
}

// the columns from the width: Tailwind md (768 px) gives 2, xl (1280 px) gives 3
export function columnCountFor(width: number): ColumnCount {
  return width >= 1280 ? 3 : width >= 768 ? 2 : 1;
}
