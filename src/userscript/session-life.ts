/// <reference lib="esnext" />
// How long an ADP session lives (owner 2026-12-07, tracker F29: "давай сначала измерим сессию через аудит"): the script
// marks the last moment it was active on a site (a signed-in page loaded, a read done); when ADP itself shows its
// timed-out page, the minutes since that mark are one lifetime. The last few are kept, so one row of the Script audit
// tells the usual idle time before anything is built on it. Only the script's own Tampermonkey storage, no request

/** the lifetimes kept, newest first */
export const SESSION_LIVES_MAX = 10;
/** `alive`: the last activity on the site, null once a timeout counted it; `lives`: minutes, newest first */
export interface SessionLives { alive: number | null; lives: number[] }

export function parseSessionLives(raw: unknown): SessionLives {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { v = null; } }
  const o = (v && typeof v === 'object' ? v : {}) as { alive?: unknown; lives?: unknown };
  const alive = typeof o.alive === 'number' && Number.isFinite(o.alive) ? o.alive : null;
  const lives = Array.isArray(o.lives) ? o.lives.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0).slice(0, SESSION_LIVES_MAX) : [];
  return { alive, lives };
}

/** the script was active on the site now */
export const sessionAlive = (s: SessionLives, now: number): SessionLives => ({ alive: now, lives: s.lives });

/**
 * ADP showed its timed-out page now: one lifetime, the whole minutes since the last activity. Counted once: the mark
 * is used up, so a reload of the same timed-out page adds nothing (minutes null)
 */
export function sessionEnded(s: SessionLives, now: number): { next: SessionLives; minutes: number | null } {
  if (s.alive === null || now < s.alive) return { next: s, minutes: null };
  const minutes = Math.round((now - s.alive) / 60_000);
  return { next: { alive: null, lives: [minutes].concat(s.lives).slice(0, SESSION_LIVES_MAX) }, minutes };
}

/** the audit line: "22 min after the last activity; last 4: 22, 21, 23, 22 min (shortest 21, longest 23)" */
export function livesText(minutes: number | null, lives: number[]): string {
  const now = minutes === null ? 'the last activity is not known (counted once per session)' : `${minutes} min after the last activity`;
  if (!lives.length) return now;
  return `${now}; last ${lives.length}: ${lives.join(', ')} min (shortest ${Math.min(...lives)}, longest ${Math.max(...lives)})`;
}
