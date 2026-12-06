/// <reference lib="esnext" />
// Where a drop-down list opens (owner 2026-12-06: the Frequency quick list of Positions showed one line, the table's head
// box cut it): drawn over the page at the button, under it, kept 8 px inside the window on the right and the left, and
// no taller than the room left under the button (at least MIN_ROOM, the list scrolls inside)
export const EDGE = 8;
export const GAP = 4;
export const MIN_ROOM = 120;
export const MAX_ROOM = 288; // max-h-72

export function listSpot({ anchor, width, view }: { anchor: { left: number; bottom: number }; width: number; view: { width: number; height: number } }): { left: number; top: number; maxHeight: number } {
  const left = Math.max(EDGE, Math.min(anchor.left, view.width - width - EDGE));
  const top = anchor.bottom + GAP;
  return { left: Math.round(left), top: Math.round(top), maxHeight: Math.round(Math.min(MAX_ROOM, Math.max(MIN_ROOM, view.height - top - EDGE))) };
}
