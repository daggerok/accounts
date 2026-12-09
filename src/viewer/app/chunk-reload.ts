/// <reference lib="esnext" />
// A page of the viewer is a chunk of its own, loaded when it is first opened (review PERF1, 2026-12-08). A tab left open
// across a deploy asks for a chunk name the new site no longer has: the load fails. Then the page reloads once to get the
// new names; a second failure within a minute is a real one and goes to the error screen, so a broken site never loops
export const CHUNK_RELOAD_KEY = 'accounts.chunk-reload';
export const CHUNK_RELOAD_GAP_MS = 60_000;

/** reload after a failed chunk load: never reloaded, or the last reload was more than a minute ago */
export const shouldReload = (lastAt: number | null, now: number, gap = CHUNK_RELOAD_GAP_MS): boolean => lastAt === null || !Number.isFinite(lastAt) || now - lastAt > gap;
