/// <reference lib="esnext" />
// The ADP tabs stay signed in by themselves (owner 2026-12-07, tracker F29: "how i can keep it open if its expiring,
// you must always do refreshes and keep it open active"): while 👀 is on, the working mykplan tab and the Workforce tab
// load their own page again (a plain GET, the same page) before the session would time out. The period comes from the
// session lifetimes measured since 0.1.110 (session-life.ts): the shortest one minus a margin, within bounds. A page
// never reloads while it reads or fills days, nor right after the owner typed or clicked on it. Pure: the caller gives
// the clock, the lifetimes and the state of the page

/** the period while no lifetime is measured yet */
export const KEEP_ALIVE_DEFAULT_MS = 10 * 60_000;
/** never more often: a lifetime this short is no idle timeout (a Log Off right after a sign-in) and is left out */
export const KEEP_ALIVE_MIN_MS = 5 * 60_000;
/** never less often, whatever was measured (a sleep of the computer makes a lifetime look long) */
export const KEEP_ALIVE_MAX_MS = 30 * 60_000;
/** taken off the shortest lifetime: a background tab's timers run late (Chrome lines them up to a minute) */
export const KEEP_ALIVE_MARGIN_MS = 5 * 60_000;
/** how often an open page looks whether the reload is due */
export const KEEP_ALIVE_TICK_MS = 30_000;
/** the owner typed or clicked on the page this recently: no reload (a form being filled stays as it is) */
export const KEEP_ALIVE_IN_USE_MS = 2 * 60_000;

/** the idle timeouts among the lifetimes (minutes): those of KEEP_ALIVE_MIN_MS and longer */
const idle = (lives: readonly number[]): number[] => lives.filter((n) => Number.isFinite(n) && n * 60_000 >= KEEP_ALIVE_MIN_MS);

/** ms between two reloads: the shortest idle lifetime minus the margin, within KEEP_ALIVE_MIN_MS..KEEP_ALIVE_MAX_MS */
export function keepAliveMs(lives: readonly number[]): number {
  const ok = idle(lives);
  if (!ok.length) return KEEP_ALIVE_DEFAULT_MS;
  const ms = Math.min(...ok) * 60_000 - KEEP_ALIVE_MARGIN_MS;
  return Math.min(KEEP_ALIVE_MAX_MS, Math.max(KEEP_ALIVE_MIN_MS, ms));
}

/** the details of the audit row: "every 17 min (shortest of 4 measured sessions 22 min, minus 5)" */
export function keepAliveText(lives: readonly number[]): string {
  const ok = idle(lives);
  const every = `every ${Math.round(keepAliveMs(lives) / 60_000)} min`;
  if (!ok.length) return `${every} (no session lifetime measured yet)`;
  return `${every} (shortest of ${ok.length} measured sessions ${Math.min(...ok)} min, minus ${KEEP_ALIVE_MARGIN_MS / 60_000})`;
}

/**
 * The page loads itself again now: 👀 on, this tab is the working one, nothing runs on it, the owner did not use it in
 * the last KEEP_ALIVE_IN_USE_MS, and `period` passed since the page loaded (the site's own idle timer starts there)
 */
export const keepAliveDue = (s: { watching: boolean; lead: boolean; busy: boolean; loadedAt: number; usedAt: number; now: number; period: number }): boolean =>
  s.watching && s.lead && !s.busy && s.now - s.usedAt >= KEEP_ALIVE_IN_USE_MS && s.now - s.loadedAt >= s.period;

/**
 * Where the mykplan keep-alive goes: the same address loaded with a GET (location.replace), never location.reload(),
 * which after one of the site's own form posts would send that form again. Without the part after #, so it is a full
 * load and not a jump inside the page
 */
export const keepAliveUrl = (href: string): string => href.split('#')[0]!;

/**
 * Which viewer tab opens a closed mykplan tab again on its timer: the one seen last (the same mark that takes the focus
 * back after a sign-in), or any of them once that one is gone (it drops the mark when it closes), so two viewers never
 * open two tabs at the same moment
 */
export function viewerOpens(lastSeen: unknown, me: string): boolean {
  const id = (lastSeen as { id?: unknown } | null)?.id;
  return typeof id !== 'string' || id === me;
}
