/// <reference lib="esnext" />
// The z-index ladder of the page (review CSS3): every layer that has to stand over or under another one is named here,
// lowest first, as a literal Tailwind class (a class built from a number is never found by the scan). A new floating
// thing takes the rung it belongs to instead of a number of its own; layers.test.ts keeps the order and finds a stray one
//   gutter scrollbars 15 and 16 (index.css .gutter-bar, [data-over-bars]) < tabs 20 < over 30 < panel 45 < zoom 50 < notice 60 < tip 70
export const Z = {
  /** the tabs line, stuck under the navbar */
  tabs: 'z-20',
  /** over the tabs: the pages line of a scrolled phone Summary, the dropdown menus, the update bubble under 👀 */
  over: 'z-30',
  /** the Settings panel sliding down over the page: over the gutter bars, under the ⤢ windows */
  panel: 'z-[45]',
  /** a ⤢ window with the dim behind it */
  zoom: 'z-50',
  /** the 🔔 popups: always seen, also over a window and the panel */
  notice: 'z-[60]',
  /** a tip or a pick list drawn at the page edge by a fixed box: over everything above, also inside a window */
  tip: 'z-[70]',
} as const;
