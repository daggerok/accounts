/// <reference lib="esnext" />
// The fade above the footer (ui/useFooterFade.ts) shows only while the page goes on under it: at the very end of a page
// the last card stands right on the footer, and the fade would lie over it

/** there is more to scroll to; a scroll lands on whole pixels, so less than a pixel and a half of rest is the end */
export const moreBelow = (top: number, view: number, full: number): boolean => full - view - top > 1;

/** the page has gone under the panel stuck to the top: at the start of a page the first card stands a gap below it */
export const scrolledUnder = (top: number): boolean => top > 1;
