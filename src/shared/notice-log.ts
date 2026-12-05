/// <reference lib="esnext" />
// The notifications map (owner 2026-12-05: "collect all out possible different kinds of notifications and create a little
// audit page for them as a map, so each time new notification will arrive it will override previous and we will see only
// last notificaations"): every notice has a kind, and the log keeps one notice per kind, the newest. The script keeps the
// log of its notices in Tampermonkey storage and the viewer the log of its own in localStorage (NOTICE_LOG_KEY), both
// whatever 🔔 says: the switch decides only whether a popup shows. The viewer's page #notices draws both logs over the
// catalog of every kind (viewer/app/notice-catalog.ts)
import { readNotice, type Notice, type NoticeSite } from './notice';
import type { Word } from './notice-words';

/** where a notice comes from: a site tab of the script, or the viewer itself */
export type NoticeGroup = NoticeSite | 'app';
export const NOTICE_GROUPS: readonly NoticeGroup[] = ['fidelity', 'adp', 'app'];
export type NoticeLog = Record<string, Notice>;

// the first line of every job that reached the sheet ("Google Sheets updated", shared/notice-words.ts `sheet`): the job
// itself is told by the line under it, so that line belongs to the kind too
const SHEETS_LINE = 'Google Sheets updated';
/** the most kinds a log keeps (the catalog has about 60): the oldest go first */
export const NOTICE_LOG_MAX = 200;

/** the group of a notice: `own` = made by the viewer itself; a notice of the script always names its site */
export const noticeGroup = (n: Notice, own = false): NoticeGroup => (own || !n.site ? 'app' : n.site);

/** how many of the first lines make the kind: two after the generic sheet line, else one */
export const kindLines = (n: Notice): number => (n.words && n.words.length > 1 && n.words[0]!.key === SHEETS_LINE ? 2 : 1);

/**
 * The kind of a notice: its group, its level and its first sentence key (with the second one after the generic sheet
 * line), or its first text line when it has no words. `own`: a notice the viewer made (its group is `app`)
 */
export function noticeKind(n: Notice, own = false): string {
  const what = n.words ? n.words.slice(0, kindLines(n)).map((w) => w.key).join(' | ') : n.text.split('\n')[0]!.trim();
  return `${noticeGroup(n, own)}:${n.level}:${what}`;
}

/** the group a kind belongs to, read from the kind itself */
export const groupOfKind = (kind: string): NoticeGroup => {
  const g = kind.slice(0, kind.indexOf(':'));
  return g === 'fidelity' || g === 'adp' ? g : 'app';
};

/** the log with this notice in it: one per kind, the newest `at` kept; past `max` kinds the oldest go */
export function recordNotice(log: NoticeLog, n: Notice, own = false, max = NOTICE_LOG_MAX): NoticeLog {
  const kind = noticeKind(n, own);
  const was = log[kind];
  if (was && was.at > n.at) return log;
  return newest({ ...log, [kind]: n }, max);
}

// at most `max` kinds, the newest; the log given is changed in place
function newest(log: NoticeLog, max: number): NoticeLog {
  const kinds = Object.keys(log);
  if (kinds.length > max) kinds.sort((a, b) => log[b]!.at - log[a]!.at).slice(max).forEach((k) => { delete log[k]; });
  return log;
}

/**
 * A log read back from storage or a message (JSON text or the parsed value): only well formed notices under the kind
 * they really are, junk dropped; nothing usable is an empty log
 */
export function parseNoticeLog(raw: unknown): NoticeLog {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return {}; }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: NoticeLog = {};
  const given = value as Record<string, unknown>;
  Object.keys(given).forEach((kind) => {
    const n = readNotice(given[kind]);
    if (n && (kind === noticeKind(n) || kind === noticeKind(n, true))) out[kind] = n;
  });
  return newest(out, NOTICE_LOG_MAX);
}

// the values of a line that say which site it is about stay in the title of a kind, and the sign-in gap of that site
// (Fidelity 30 minutes, ADP 10: a rule of the site, not data); every other value is the data of one notice and shows as … there
const KEEP_IN_TITLE = ['site', 'minutes'];
/** the title of a kind: its lines (kindLines) with the values of one notice as …; none for a notice of plain text */
export function titleWords(n: Notice): Word[] | null {
  if (!n.words) return null;
  return n.words.slice(0, kindLines(n)).map((w) => {
    if (!w.params) return w;
    const params: Record<string, string | number> = {};
    Object.keys(w.params).forEach((k) => { params[k] = KEEP_IN_TITLE.indexOf(k) >= 0 ? w.params![k]! : '…'; });
    return { key: w.key, params };
  });
}

/** the lines of a notice under its title: every line but the title's own lines that carry no value of their own */
export function detailWords(n: Notice): Word[] {
  if (!n.words) return [];
  const head = kindLines(n);
  return n.words.filter((w, i) => i >= head || (!!w.params && Object.keys(w.params).some((k) => KEEP_IN_TITLE.indexOf(k) < 0)));
}
