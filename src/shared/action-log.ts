/// <reference lib="esnext" />
// The audit of the script's actions (owner 2026-12-07: "some kind of audit page where I will see full list of lastly
// scripts actions result, so each new same action will override previous one, but all actions to all the
// accounts/pages and or which are different should be always there with result (if ok or failed), details, and how
// many minutes:seconds ago it was executed", "table should be updating as new data / results comes like in realtime",
// "its enough to live in browser"). One entry per action and scope ("so uniq key is accounts and action"): the scope is a
// node of the navbar's tree (viewer app/scope-tree.ts): a Fidelity account 'fidelity:<number>', the whole source
// 'fidelity' or 'adp', or 'adp:401k', 'adp:pay', so the table follows the ticked boxes (owner: "use all our checkboxes in
// navbar ... so we will see what is going on for selected checkboxes"). The newest result of the same action replaces the
// older one, whichever page it ran on (the page is shown, not part of the key). Kept in the script's Tampermonkey storage only, never in
// the sheet; the viewer shows it in ⚙️ Settings. Pure: the storage and the clock come from the caller

// the scopes, the ids of the viewer's tree (viewer app/pages.ts holds the same leaf ids, a test keeps them equal)
export const SCOPE_FIDELITY = 'fidelity';
export const SCOPE_ADP = 'adp';
export const SCOPE_401K = 'adp:401k';
export const SCOPE_PAY = 'adp:pay';
export const fidelityScope = (number: string): string => `${SCOPE_FIDELITY}:${number}`;

export type ActionResult = 'ok' | 'warning' | 'failed';
export interface ActionEntry { page: string; action: string; scope: string; result: ActionResult; details: string; at: number }
export type ActionLog = Record<string, ActionEntry>;

/** the most entries kept: the oldest go first past it */
export const ACTION_LOG_MAX = 300;
const DETAILS_MAX = 400;

export const actionId = (e: Pick<ActionEntry, 'action' | 'scope'>): string => `${e.action}|${e.scope}`;

/** the log with this result in, replacing the older result of the same action; past ACTION_LOG_MAX the oldest go */
export function recordAction(log: ActionLog, e: ActionEntry): ActionLog {
  const out: ActionLog = { ...log, [actionId(e)]: { ...e, details: e.details.slice(0, DETAILS_MAX) } };
  const ids = Object.keys(out);
  if (ids.length <= ACTION_LOG_MAX) return out;
  ids.sort((a, b) => out[a]!.at - out[b]!.at).slice(0, ids.length - ACTION_LOG_MAX).forEach((id) => { delete out[id]; });
  return out;
}

const RESULTS: readonly ActionResult[] = ['ok', 'warning', 'failed'];
const str = (v: unknown): v is string => typeof v === 'string';
/** the stored log back, well formed entries only (a broken one is dropped, never the whole log) */
export function parseActionLog(raw: unknown): ActionLog {
  let v: unknown = raw;
  try { if (str(raw)) v = JSON.parse(raw); } catch { return {}; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: ActionLog = {};
  Object.values(v as Record<string, unknown>).forEach((x) => {
    const e = x as Partial<ActionEntry> | null;
    if (!e || !str(e.page) || !str(e.action) || !str(e.scope) || !str(e.details) || typeof e.at !== 'number' || RESULTS.indexOf(e.result as ActionResult) < 0) return;
    const entry: ActionEntry = { page: e.page, action: e.action, scope: e.scope, result: e.result as ActionResult, details: e.details, at: e.at };
    out[actionId(entry)] = entry;
  });
  return out;
}

/**
 * Is an entry of this scope shown for the ticked boxes of the navbar: nothing ticked shows everything (as on every
 * page); else a leaf when it is ticked, a source ('fidelity', 'adp') when any of its leaves is
 */
export function inScope(scope: string, ticked: readonly string[]): boolean {
  if (!ticked.length) return true;
  return ticked.some((l) => l === scope || l.startsWith(`${scope}:`));
}

/** the entries, the newest first */
export const actionRows = (log: ActionLog): ActionEntry[] => Object.values(log).sort((a, b) => b.at - a.at);

/**
 * A line of the script's panel as an action: "!pay statements: Failed to fetch" -> pay statements, failed, the rest as
 * the details ('!' failed, '~' warning, else ok; the time the panel appends at the end is dropped, the table has its
 * own). A line still at work ("…" at its end) is no result yet: null
 */
export function actionOfStatus(line: string): { action: string; result: ActionResult; details: string } | null {
  const [first = '', ...more] = line.split('\n');
  const result: ActionResult = first.startsWith('!') ? 'failed' : first.startsWith('~') ? 'warning' : 'ok';
  const text = first.replace(/^[!~]/, '').replace(/ (· )?\d{1,2}:\d{2}(:\d{2})?( ?[AP]M)?$/i, '').trim();
  if (!text || /…$/.test(text)) return null;
  const at = text.indexOf(': ');
  const action = at > 0 ? text.slice(0, at) : text;
  const details = [at > 0 ? text.slice(at + 2) : ''].concat(more).filter(Boolean).join('\n');
  return { action, result, details };
}

/** how long ago, minutes:seconds ("0:07", "12:40"), past an hour h:mm:ss, past a day "2d 3:04:05" */
export function agoText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const sec = s % 60;
  const min = Math.floor(s / 60) % 60;
  const hours = Math.floor(s / 3600);
  if (hours === 0) return `${Math.floor(s / 60)}:${two(sec)}`;
  if (hours < 24) return `${hours}:${two(min)}:${two(sec)}`;
  return `${Math.floor(hours / 24)}d ${hours % 24}:${two(min)}:${two(sec)}`;
}
