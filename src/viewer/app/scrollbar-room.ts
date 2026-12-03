/// <reference lib="esnext" />
// The room a box's own scrollbar takes at its right side (owner 2026-12-03: the cards ended further from the right edge
// than the navbar, "we should always have same spacing no matter if there are scroll or not"). A mouse on a Mac, Windows
// and Linux give a classic scrollbar about 15 px wide that stays in the box even while transparent; a trackpad and a phone
// draw it over the content, 0 px. The scrolling part of the page takes that room off its right padding (ui/App.tsx), so
// the cards end on the navbar's line, the scrollbar in the middle of the gutter

/** the scrollbar's width from a box's outer and inner widths (no borders on the box): never below 0 */
export const scrollbarRoom = (offsetWidth: number, clientWidth: number): number => Math.max(0, Math.round(offsetWidth - clientWidth));
