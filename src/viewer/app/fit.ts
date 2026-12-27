/// <reference lib="esnext" />
// How many rows a card shows so it ends close to the footer (owner 2026-11-25: "add more items in our plates for Your top
// and bottom movers and for Upcoming dividends just enough to be close to the footer"): from the rows shown now and the
// room left under the card (negative = it already runs past), in steps of one row or one pair of rows, kept between
// the card's own count and all the rows there are
export function fitCount(current: number, roomPx: number, stepPx: number, min: number, max: number): number {
  if (!(stepPx > 0) || !Number.isFinite(roomPx)) return Math.max(min, Math.min(max, current));
  const next = roomPx >= 0 ? current + Math.floor(roomPx / stepPx) : current - Math.ceil(-roomPx / stepPx);
  return Math.max(min, Math.min(Math.max(min, max), next));
}

/**
 * The room under a card for `fitCount`, the same wherever the page is scrolled to (owner 2026-12-06: with the Summary
 * scrolled down a fresh read measured again and the Dividends card grew to 20 rows, the cards under it pushed away):
 * the footer's top minus the card's bottom as it stands with the page at its top (`scrolled` = how far the page's
 * scroll box is scrolled). A card under the fold gets a negative room and keeps its least rows
 */
export function fitRoom({ footTop, cardBottom, scrolled, gutter }: { footTop: number; cardBottom: number; scrolled: number; gutter: number }): number {
  return footTop - gutter - (cardBottom + Math.max(0, scrolled));
}

/**
 * A card that starts under the first screen (the Fidelity cards under the Combined cards) has no footer to end at:
 * it keeps its own count of rows instead of shrinking to the least
 */
export function fitApplies({ footTop, cardTop, scrolled }: { footTop: number; cardTop: number; scrolled: number }): boolean {
  return cardTop + Math.max(0, scrolled) < footTop;
}

/**
 * A size change after a card's own row change is not a reason to start counting rounds again (useFitRows): the card that
 * grew pushes the cards in the packed columns, and two cards that answer each other's change could go on forever. The
 * page around the cards (the settings, the tabs panel, the window) always starts again; a change of the cards themselves
 * only when no card changed its rows in the last `FIT_SELF_MS` (new data, a card of another column growing)
 */
export const FIT_SELF_MS = 300;
export function fitRestarts(byPage: boolean, msSinceOwnChange: number): boolean {
  return byPage || msSinceOwnChange > FIT_SELF_MS;
}

/**
 * The phone's Positions table (owner 2026-11-27: the ticker column was too wide, "we must fit the 4 first columns ...
 * on the mobile view screen"): the width of a plain column, so the Symbol column and four of them fill the table's box
 * exactly; never so narrow that +12.34% is cut, never wider than a readable gap
 */
export const PHONE_SYMBOL_W = 76;
export const PHONE_EDGE = 4;
export const phoneColumnWidth = (boxWidth: number): number => Math.max(60, Math.min(84, Math.floor((boxWidth - PHONE_SYMBOL_W - PHONE_EDGE) / 4)));

/** what a measured value carries besides its text (ui/Positions.tsx valueWidth): the cell padding of the 14 px table */
export const VALUE_PAD = 18;
const PHONE_PAD = 6; // the side padding of a cell of the phone table (index.css .pos-table.compact)
/**
 * A column of the phone's table is never narrower than what it holds, totals included, so no amount ends in dots (owner
 * 2026-12-27): `plain` is phoneColumnWidth, `value` the widest value as measured for the 14 px table (0: none), `word`
 * the longest word of the name at 12 px (the name wraps between words), `icon` what stands before the name. The phone draws
 * the value at 11 px and the name at 10 (2 px more: the canvas measures a long word a little short)
 */
export const phoneFit = ({ plain, value = 0, word = 0, icon = 0 }: { plain: number; value?: number; word?: number; icon?: number }): number =>
  Math.max(plain, value > VALUE_PAD ? Math.ceil((value - VALUE_PAD) * 11 / 14) + PHONE_PAD : 0, word > 0 ? Math.ceil(word * 10 / 12) + icon + PHONE_PAD + 2 : 0);

/**
 * The width of a Positions column (owner 2026-11-28: "we don't need to have such wide columns if there are no such data
 * required for them"): as wide as the widest of what it holds, its name in the head with the type badge, its longest
 * value, and a filter input one can still type into; a column with a fixed design width (a range bar) keeps that
 */
export const COLUMN_MIN = 84;
// no upper limit: a text is shown whole, however long (owner 2026-11-28: "we will see as much as we can")
// `min`: the least width, COLUMN_MIN for the filter input; a column with no filter (Fund.) passes 0 and takes only what it shows
export const columnWidth = (need: { head: number; value: number; fixed?: number; min?: number }): number => Math.ceil(Math.max(need.min ?? COLUMN_MIN, need.head, need.value, need.fixed ?? 0));

/**
 * The room a column's name needs in the head when it may take two lines (owner 2026-11-28: "its %, not absolute dollar
 * amount values", "do all": a column of short values must not be as wide as its long name): the name is cut at the
 * space that makes its wider line the narrowest. `widthOf` measures a piece of text; `arrow`: the room of the sort
 * arrow, which stands after the last word, 0 for a column that is not the sorted one
 */
export function nameRoom(name: string, widthOf: (text: string) => number, arrow = 0): number {
  const words = name.split(' ').filter(Boolean);
  let best = widthOf(name) + arrow;
  for (let i = 1; i < words.length; i++) {
    const lines = Math.max(widthOf(words.slice(0, i).join(' ')), widthOf(words.slice(i).join(' ')) + arrow);
    if (lines < best) best = lines;
  }
  return best;
}

/**
 * The chart's height in a full screen window (owner 2026-12-05: the zoomed chart was smaller than on its card, "fix should
 * make it full screen view"): all the room its box measured, at least `least`; before the first measure (or with no
 * layout, in tests) the `fallback`
 */
export const roomHeight = ({ measured, fallback, least = 200 }: { measured: number; fallback: number; least?: number }): number =>
  measured > 0 ? Math.max(least, Math.floor(measured)) : fallback;
