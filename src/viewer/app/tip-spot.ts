/// <reference lib="esnext" />
// Where a tooltip with several lines opens (owner 2026-12-06: "better to show tooltip on hover, not change a size of the
// plate"): drawn over the page at its line, on the side with more room (over the line or under it), kept 8 px inside
// the window, and no taller than that room (it scrolls inside)
import { EDGE, GAP } from './list-spot';

export type TipSpot = { left: number; maxHeight: number; top?: number; bottom?: number };

export function tipSpot({ anchor, width, view }: { anchor: { left: number; top: number; bottom: number }; width: number; view: { width: number; height: number } }): TipSpot {
  const left = Math.round(Math.max(EDGE, Math.min(anchor.left, view.width - width - EDGE)));
  const over = anchor.top - GAP - EDGE;
  const under = view.height - anchor.bottom - GAP - EDGE;
  // `bottom` is measured from the window's bottom edge, so a tooltip over the line grows up from it
  return over >= under ? { left, bottom: Math.round(view.height - anchor.top + GAP), maxHeight: Math.round(Math.max(0, over)) } : { left, top: Math.round(anchor.bottom + GAP), maxHeight: Math.round(Math.max(0, under)) };
}
