/// <reference lib="esnext" />
// The order of the things in the row of the page tabs (CSS `order`; the tablist leaves no box, so the tabs and the
// icon buttons lie in one row). Owner 2026-12-14: 🔍 Screens takes the place of merge; 2026-12-21: it stands right before Positions, and the merge switch follows the word Positions. Every tab keeps the table's order (app/pages.ts)

/** the place of tab `i` of the list: the first one, then a free place after each tab for an icon that follows it */
export const tabOrder = (i: number): number => (i === 0 ? 1 : 2 * i + 2);

/** 🔍 Screens: right before the tab at `positions` (owner 2026-12-21: before Positions, not before Categories); right after the first tab when there is no Positions */
export const screensOrder = (positions: number): number => (positions > 0 ? tabOrder(positions) - 1 : 2);

/** the merge switch: right after the tab at `positions` (its index in the list) */
export const mergeOrder = (positions: number): number => tabOrder(positions) + 1;
