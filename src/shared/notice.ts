/// <reference lib="esnext" />
// Notifications of the script's jobs (owner 2026-11-25: "notify when its done or send an error", "in setting enable
// notification ... success color - our theme, red color - error", "by default disabled", "user can change"): one switch
// in Tampermonkey storage, set from the viewer's ⚙️ or the 🔔 of a panel, both see each change at once. While it is on,
// each finished job or error of a site tab leaves the newest notice for the viewer, which shows it as a popup; never a
// browser notification (owner 2026-11-30: "we dont want to see chrome notification, we need only inside viewer app
// notifications"; the heartbeat that chose between the two went with it)
import { say, wordsOf, type Word } from './notice-words';

export const NOTIFY_KEY = 'accounts.notify'; // boolean, off when missing
export const NOTICE_KEY = 'accounts.notice'; // the newest Notice as JSON
// the last notice of each kind, kept whatever 🔔 says (shared/notice-log.ts; owner 2026-12-05: "each time new
// notification will arrive it will override previous and we will see only last notificaations"): the script's own in
// Tampermonkey storage, the viewer's own under the same name in its localStorage
export const NOTICE_LOG_KEY = 'accounts.noticeLog';
// a success closes by itself after 10 s (it was 6: owner 2026-11-25 "show toast 2 times longer", then "10 sec fine"), an
// error stays until closed
export const NOTICE_OK_MS = 10_000;
// a click anywhere else on the page closes a popup that has been on screen this long (owner 2026-11-25: "disappear if
// after notification showup after 2 seconds we have clicked anywhere else on the page"): the first 2 s protect it from
// the click that was already on its way when it appeared
export const NOTICE_CLICK_AWAY_MS = 2_000;
/** a click on the page closes the popup: not a click inside it, and not in its first NOTICE_CLICK_AWAY_MS */
export const clickCloses = (inside: boolean, shownForMs: number): boolean => !inside && shownForMs >= NOTICE_CLICK_AWAY_MS;
/**
 * The lines of a popup under its title are items with a dot each only when there are two or more of them (owner
 * 2026-12-08: "dot only make sense to add if we have few items ... for each item we can see such dot"); a notice of one
 * line, or of a title and one detail, has no dot at all
 */
export const itemDots = (lines: number): boolean => lines - 1 >= 2;
export const NOTICE_MAX_AGE_MS = 60_000; // an older notice is not shown when a viewer opens later

// owner 2026-12-04: "if its not our app, then we must show not red error but orange warning": red only when something of
// ours broke (the script, a read, the sheet), orange when a site, the browser or the reader's own step stands in the way
// (an outage, a login code, a permission); a warning stays until closed like an error
export type NoticeLevel = 'ok' | 'warning' | 'error';
const LEVELS: readonly NoticeLevel[] = ['ok', 'warning', 'error'];
/** the colour of a notice: the palette's ring for a success, orange for a warning, red for an error */
export const noticeAccent = (level: NoticeLevel): string => (level === 'error' ? 'var(--loss)' : level === 'warning' ? 'var(--warn)' : 'var(--brand-ring)');
// `text`: the notice in English (a viewer older than the words); `words`: its sentences
// as keys with values (notice-words.ts), so the viewer says it in its own language
// `site`: whom the notice is about, shown on it (owner 2026-11-30: "make sure that when we see any notifications we know
// what they are related to Fidelity or ADP")
export type NoticeSite = 'fidelity' | 'adp';
export interface Notice { at: number; level: NoticeLevel; text: string; words?: Word[]; site?: NoticeSite }

/** a notice: plain text, or sentences said in English as its `text` */
export function noticeOf(level: NoticeLevel, what: string | readonly Word[], at: number, site?: NoticeSite): Notice {
  const of = site ? { site } : {};
  if (typeof what === 'string') return { at, level, text: what.slice(0, 300), ...of };
  return { at, level, text: say(what).slice(0, 300), words: what.slice(), ...of };
}

export const makeNotice = (level: NoticeLevel, what: string | readonly Word[], at: number, site?: NoticeSite): string => JSON.stringify(noticeOf(level, what, at, site));

/**
 * the popups on screen: the new notice last, at most `max`. A notice that says what one on screen already says takes
 * its place (owner 2026-11-26: two reads in a row stacked the same error twice)
 */
export function pushNotice(list: readonly Notice[], n: Notice, max = 3): Notice[] {
  return list.filter((x) => x.level !== n.level || x.text !== n.text || x.site !== n.site).concat(n).slice(-max);
}

/** a notice read back from storage or a message, already parsed: well formed or none (its age is not looked at) */
export function readNotice(raw: unknown): Notice | null {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as Notice;
  if (typeof n.at !== 'number' || !Number.isFinite(n.at) || LEVELS.indexOf(n.level) < 0 || typeof n.text !== 'string' || !n.text) return null;
  const words = wordsOf(n.words);
  const site = n.site === 'fidelity' || n.site === 'adp' ? { site: n.site } : {};
  const text = n.text.slice(0, 300);
  return words ? { at: n.at, level: n.level, text, words, ...site } : { at: n.at, level: n.level, text, ...site };
}

/** a notice young enough to show now */
export const noticeFresh = (n: Notice, now: number): boolean => now - n.at >= 0 && now - n.at < NOTICE_MAX_AGE_MS;

/** a notice worth showing now: well formed and fresh */
export function freshNotice(raw: unknown, now: number): Notice | null {
  if (typeof raw !== 'string') return null;
  try {
    const n = readNotice(JSON.parse(raw));
    return n && noticeFresh(n, now) ? n : null;
  } catch {
    return null;
  }
}
