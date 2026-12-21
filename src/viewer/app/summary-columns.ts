// Where the Summary's columns end. The cards pack into CSS columns, and a browser balances columns by the height of every
// card, so the Upcoming dividends card (tall as Dividends, short as Earnings with "No earnings dates") moved the cards
// before it between columns (owner 2026-12-21: "we change completly layout! it must not be changed at all!"). A column
// that ends after a fixed card does not depend on any height: what comes before it and the card itself stay put,
// only the cards after Upcoming (the last column) flow below.
// Tailwind sees these class names as whole words: each is written out, never built.
// movers: the end of the first column from xl (3 columns); dividends: the end of the second column from xl, and the end
// of the first one from md (2 columns); the rest of the cards go to the last column
export const COLUMN_END_CLASS: Record<string, string> = {
  movers: 'xl:break-after-column',
  dividends: 'md:break-after-column',
};

export function columnEndClass(cardId: string): string {
  return COLUMN_END_CLASS[cardId] ?? '';
}

// The columns the cards fall into for `cols` columns (1, 2 or 3), in the order of the page: the same function the CSS
// above follows, for the test. `ids`: the cards shown, in order.
export function columnsOf(ids: string[], cols: 1 | 2 | 3): string[][] {
  const ends = cols === 3 ? ['movers', 'dividends'] : cols === 2 ? ['dividends'] : [];
  const out: string[][] = [[]];
  for (const id of ids) {
    out[out.length - 1].push(id);
    if (ends.includes(id)) out.push([]);
  }
  return out;
}
