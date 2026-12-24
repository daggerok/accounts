/// <reference lib="esnext" />
// A Google token that Sheets answered 401 to although its own clock says it still works (seen live 2026-12-24, the reason
// is not known). The script cannot renew it, only the viewer can, so the script keeps a mark of the token and the viewer
// is told (shared/bridge.ts accounts:token-rejected). A mark is the expiry time of the token in milliseconds, which names
// it well enough and says nothing about its value: the value is never stored or logged here
import { renewDue } from './gis';

/** a mark is kept this long after its token ran out, so a viewer opened a little later still learns of it */
const KEEP_AFTER_MS = 60 * 60_000;
/** the most marks kept, the newest last */
const MAX = 10;
/** a token renewed after a rejection and rejected again within this time is not renewed once more by itself */
export const REPEAT_MS = 10 * 60_000;

/** the marks from their JSON text; null when it is no list of times */
export function parseRejected(raw: unknown): number[] | null {
  if (typeof raw !== 'string') return null;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) && v.length <= MAX && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (v as number[]) : null;
  } catch { return null; }
}

/** the marks with this token in them, old ones dropped; `first`: nobody marked it before */
export function withRejected(marks: readonly number[], expiresAt: number, now: number): { marks: number[]; first: boolean } {
  const first = marks.indexOf(expiresAt) < 0;
  return { marks: marks.filter((m) => m !== expiresAt && m > now - KEEP_AFTER_MS).concat([expiresAt]).slice(-MAX), first };
}

/** the token of the viewer has to be renewed: it is about to run out, or the script saw it rejected */
export const renewNeeded = (token: { expiresAt: number } | null, marks: readonly number[], now: number): boolean =>
  !!token && (marks.indexOf(token.expiresAt) >= 0 || renewDue(token.expiresAt, now));

/**
 * What the viewer does about the marks of the script: its own token is the rejected one -> `renew` it, or `signIn` (☁️)
 * when it was renewed for that reason a moment ago (`renewedAt`), so Google's window never opens at every click; its
 * token is another one, the rejected one was replaced already -> `handOver` this one; no marks, no token -> `none`
 */
export function rejectedStep(token: { expiresAt: number } | null, marks: readonly number[], renewedAt: number, now: number): 'renew' | 'signIn' | 'handOver' | 'none' {
  if (!token || !marks.length) return 'none';
  if (marks.indexOf(token.expiresAt) < 0) return 'handOver';
  return now - renewedAt < REPEAT_MS ? 'signIn' : 'renew';
}

/** a token getter that tells when the token it gives is a new one (renewed after a 401 or because it ran out) */
export function tellingGetter(auth: { get: (force: boolean) => Promise<string>; peek: () => { expiresAt: number } | null }, renewed: () => void): (force: boolean) => Promise<string> {
  return async (force) => {
    const before = auth.peek()?.expiresAt;
    const value = await auth.get(force);
    if (auth.peek()?.expiresAt !== before) renewed();
    return value;
  };
}
