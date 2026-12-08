/// <reference lib="esnext" />
// The rules of a panel that slides down over the page (ui/SlidePanel.tsx, pattern slide-down-panels, overlay form)

/**
 * The most a panel may be tall: from its top down to the footer strip (at least the bottom gutter, so it never touches
 * the window's edge), never less than `least` (a short window still shows a few lines and scrolls them)
 */
export function panelRoom(top: number, view: number, foot: number, gutter = 16, least = 160): number {
  return Math.max(least, Math.floor(view - top - Math.max(foot, gutter)));
}

/**
 * A press closes the panel when it lands on the page under it (the scrolling part or the footer), not on the panel
 * itself, the navbar (its buttons work as usual: ⚙️ toggles, the language and the theme change under an open panel) or
 * a window above
 */
export const pressCloses = (at: { panel: boolean; page: boolean }): boolean => !at.panel && at.page;

/** a real ⤢ window is open: a kept ticker window parked out of sight (data-parked) is not one */
export const zoomOpen = (doc: Pick<Document, 'querySelector'>): boolean => !!doc.querySelector('[data-chart-zoom]:not([data-parked])');
