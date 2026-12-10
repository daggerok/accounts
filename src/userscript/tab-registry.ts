/// <reference lib="esnext" />
// One tab per site (owner 2026-12-10: five mykplan tabs and two Workforce tabs after a day, and a mykplan Log Off after
// a few good sign-ins). Chrome freezes or discards a hidden tab (Memory Saver, Energy Saver): its timers stop, so it no
// longer beats its site's mark (tab-beat.ts) and looked closed; the viewer then opened one more tab every 5 minutes, and
// each extra signed-in mykplan tab one more Workforce tab. The extra tabs were never reloaded (only the lead keeps its
// session alive, keep-alive.ts), so mykplan's own idle timer in one of them sent it to its Log Off page, which ended the
// one session every tab shares.
// Tampermonkey keeps a small object per tab (GM_saveTab) until the tab closes, also while Chrome holds it frozen, and
// lists them all (GM_getTabs). Each page of the script keeps there the beats of its site marks; a new tab of a site is
// opened only when no tab holds that site's mark (a frozen one too, within TAB_STUCK_MS), and a tab the script opened
// that wakes up after a pause while another tab of its site is alive closes itself.
// A pause of the whole browser (the Mac slept: owner 2026-12-10, one more mykplan and Workforce tab after the laptop was
// shut on the way to the library) stops every tab at once, the opener too: each tab keeps the pauses it saw in its
// object (notePause), and a tab silent during them is not counted as silent (watchedSince), so it still holds its site
export interface TabMark {
  /** the page that wrote the mark (common.ts PAGE_ID): a page skips its own mark */
  page?: string;
  /** the site marks this page beats (common.ts *_TAB_KEY): ms of its last beat */
  beats?: Record<string, number>;
  /** the script or the viewer opened this tab (decided on its first page, kept for every later page of the tab) */
  byScript?: boolean;
  /** the pauses this tab saw (notePause), over all its pages */
  pauses?: Pause[];
  /** ms of the last tick of this tab's page: the next page of the tab counts the time from it as a pause when long */
  tick?: number;
}
/** a stretch of time in which a page's timers did not run (the Mac slept, Chrome froze the page) */
export interface Pause { from: number; to: number }

/** a tab whose last beat is older than this is no longer counted, frozen or not (it stops holding its site) */
export const TAB_STUCK_MS = 30 * 60 * 1000;
/** a page of a tab opened this long after the opener asked for it counts as opened by the script */
export const OPENED_BY_SCRIPT_MS = 60 * 1000;

/** the mark as kept: only well formed fields */
export function markOf(raw: unknown): TabMark {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: TabMark = {};
  if (typeof r.page === 'string') out.page = r.page;
  if (typeof r.byScript === 'boolean') out.byScript = r.byScript;
  if (r.beats && typeof r.beats === 'object') {
    const beats: Record<string, number> = {};
    Object.entries(r.beats as Record<string, unknown>).forEach(([k, v]) => { if (typeof v === 'number' && Number.isFinite(v)) beats[k] = v; });
    out.beats = beats;
  }
  if (Array.isArray(r.pauses)) {
    out.pauses = (r.pauses as unknown[]).filter((p): p is Pause => !!p && typeof p === 'object'
      && Number.isFinite((p as Pause).from) && Number.isFinite((p as Pause).to) && (p as Pause).from <= (p as Pause).to)
      .map((p) => ({ from: p.from, to: p.to }));
  }
  if (typeof r.tick === 'number' && Number.isFinite(r.tick)) out.tick = r.tick;
  return out;
}

/** the last beats of a site mark in every other page's tab (GM_getTabs: { tab id: mark }) */
export function otherBeats(tabs: unknown, key: string, page: string): number[] {
  if (!tabs || typeof tabs !== 'object') return [];
  return Object.values(tabs as Record<string, unknown>).map(markOf)
    .filter((m) => m.page !== page && m.beats && typeof m.beats[key] === 'number')
    .map((m) => m.beats![key]!);
}

/** a gap between two ticks of a page longer than this is a pause (a hidden tab's timers run at least once a minute) */
export const PAUSE_MS = 2 * 60 * 1000;
/** pauses kept: those that ended within a day, the newest 20 */
const PAUSE_KEEP_MS = 24 * 60 * 60 * 1000;
const PAUSE_KEEP = 20;

/** the pauses of a tab after a tick at `now` that came `now - last` after the one before */
export const notePause = (pauses: readonly Pause[], last: number, now: number): Pause[] =>
  (last > 0 && now - last > PAUSE_MS ? [...pauses, { from: last, to: now }] : [...pauses])
    .filter((p) => now - p.to < PAUSE_KEEP_MS).slice(-PAUSE_KEEP);

/** the time the opener's tab ran between a beat and now: its pauses left out */
export const watchedSince = (beat: number, now: number, pauses: readonly Pause[]): number =>
  pauses.reduce((ms, p) => ms - Math.max(0, Math.min(p.to, now) - Math.max(p.from, beat)), now - beat);

/**
 * a tab of the site is there: it beat within TAB_STUCK_MS of the time the opener's tab ran (one Chrome froze stays
 * counted that long; the time the Mac slept is not counted, every tab slept with it)
 */
export const tabHeld = (beats: readonly number[], now: number, stuck = TAB_STUCK_MS, pauses: readonly Pause[] = []): boolean =>
  beats.some((b) => watchedSince(b, now, pauses) < stuck && b <= now + stuck);

/**
 * The first page of a tab tells whether the script opened it: no mark yet in the tab, a short history, and the opener
 * of that site asked for a tab a moment ago. A tab the owner opened is never closed by the script
 */
export const openedByScript = (s: { mark: TabMark; historyLength: number; openedAt: number; now: number }): boolean =>
  s.mark.byScript ?? (s.historyLength <= 3 && s.now - s.openedAt >= 0 && s.now - s.openedAt < OPENED_BY_SCRIPT_MS);

/**
 * A tab the script opened is superseded when it did not beat for longer than `fresh` (Chrome froze or discarded it, the
 * Mac slept) and another tab of its site beat after it, within `fresh`: that one does the work, this one closes
 */
export const superseded = (s: { byScript: boolean; mine: number; others: readonly number[]; now: number; fresh: number }): boolean =>
  s.byScript && s.mine > 0 && s.now - s.mine > s.fresh && s.others.some((b) => b > s.mine && s.now - b <= s.fresh);
