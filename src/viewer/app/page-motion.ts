/// <reference lib="esnext" />

/** a page fades in with a light lift when it opens (owner 2026-12-18): short, and it never waits for data */
export const PAGE_FADE_MS = 200;
/** the page rises this far (px) while it fades in; the same lift as a row that appears */
export const PAGE_RISE = 6;

/** which page is open: the same name for the same page, whatever its data does */
export const pageName = (kind: string, page: string | null, reference: string | null): string => `${kind}:${reference ?? page ?? ''}`;

/** plays only when another page opens: not on the first load, not when the same page draws again */
export const playsPageFade = (before: string | null, now: string): boolean => before !== null && before !== now;
