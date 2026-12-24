/// <reference lib="esnext" />
// The one protocol between the viewer page and the userscript on it (review TS1): every `accounts:*` message, its shape
// and its check live here, so a renamed type or field fails the typecheck on both ends instead of being dropped silently.
// Both ends post on the page's own window and origin. The script -> viewer messages are status only, never data (one
// way data flow: Fidelity tab -> sheet -> viewer): each is `{ type, json }`, the payload as a JSON string, so the
// script forwards what it keeps in its storage as is (`postRawToViewer`). Framework free, imports only shared code
import { parseActionLog, type ActionLog } from './action-log';
import type { Report } from './contract';
import { readNotice, type Notice } from './notice';
import { parseNoticeLog, type NoticeLog } from './notice-log';
import { parseRejected } from './sheets/rejected';
import { parseSignal, type SheetsSignal } from './sheets/sync';

export type LoginSite = 'fidelity' | 'adp';
/** a saved login as the viewer may know it: saved or not, the user name masked, auto login on or off, refused or not */
export interface LoginState { saved: boolean; user: string | null; auto: boolean; refused: boolean }
export type LoginsState = Partial<Record<LoginSite, LoginState>>;
/** the last read in the Fidelity tab */
export interface RunState { status: string; at: number; accounts?: number; positions?: number; message?: string | null }
/** a handed-over spreadsheet that waits for Allow (or was declined) on the Fidelity panel: only the tail of its id */
export type SheetPinState = { waiting: 'ask' | 'declined'; tail: string } | { waiting: null };

/** script -> viewer: the payload of each type, carried as JSON in `json` */
export interface ScriptPayloads {
  'accounts:run': RunState;
  'accounts:contract': Report;
  'accounts:watch': { on: boolean; chosen: boolean };
  'accounts:notify': { on: boolean };
  'accounts:panel': { open: boolean };
  'accounts:login': { saved: boolean };
  'accounts:logins': LoginsState;
  'accounts:sheet-pin': SheetPinState;
  'accounts:notice': Notice;
  'accounts:notice-log': NoticeLog;
  'accounts:action-log': ActionLog;
  'accounts:sheets': SheetsSignal;
  // the Google tokens Sheets rejected, each as its expiry time, never its value (sheets/rejected.ts)
  'accounts:token-rejected': number[];
}
export type ScriptType = keyof ScriptPayloads;
export type ScriptMessage = { [K in ScriptType]: { type: K; payload: ScriptPayloads[K] } }[ScriptType];

/** viewer -> script: each message whole */
export type ViewerMessage =
  | { type: 'accounts:hello' }
  | { type: 'accounts:request' }
  | { type: 'accounts:forget' }
  | { type: 'accounts:notice-log-clear' }
  | { type: 'accounts:command'; mode: 'sync' }
  | { type: 'accounts:google'; json: string }
  | { type: 'accounts:opened'; site: LoginSite }
  | { type: 'accounts:watch-set'; on: boolean }
  | { type: 'accounts:notify-set'; on: boolean }
  | { type: 'accounts:panel-set'; on: boolean }
  // the language of the viewer: the script's panels speak it too (owner 2026-12-23)
  | { type: 'accounts:lang'; lang: 'en' | 'ru' }
  | { type: 'accounts:login-set'; site: LoginSite; user: string; pass: string }
  | { type: 'accounts:login-forget'; site: LoginSite }
  | { type: 'accounts:login-auto'; site: LoginSite; on: boolean }
  // the held stocks and ETFs no published feed has (app/feeds.ts feedless): the script reads their price history too
  | { type: 'accounts:feedless'; symbols: string[] };

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const json = (raw: string): unknown => { try { return JSON.parse(raw); } catch { return undefined; } };
const isSite = (v: unknown): v is LoginSite => v === 'fidelity' || v === 'adp';
/** the most symbols one feedless list may carry, and the shape of each */
export const FEEDLESS_MAX = 200;
const TICKER = /^[A-Z0-9][A-Z0-9./-]{0,11}$/;

/** the logins the script posted, checked; anything else is null */
export function parseLogins(raw: unknown): LoginsState | null {
  const v = typeof raw === 'string' ? json(raw) : raw;
  if (!v || typeof v !== 'object') return null;
  const out: LoginsState = {};
  (['fidelity', 'adp'] as const).forEach((s) => {
    const l = (v as Record<string, unknown>)[s] as Partial<LoginState> | undefined;
    if (l && typeof l === 'object') out[s] = { saved: l.saved === true, user: typeof l.user === 'string' ? l.user : null, auto: l.auto !== false, refused: l.refused === true };
  });
  return out;
}

// each script payload checked from its JSON text: null when the shape is wrong
const readers: { [K in ScriptType]: (raw: string) => ScriptPayloads[K] | null } = {
  'accounts:run': (raw) => { const v = json(raw); return record(v) && typeof v.status === 'string' && typeof v.at === 'number' ? (v as unknown as RunState) : null; },
  'accounts:contract': (raw) => { const v = json(raw); return record(v) && Array.isArray(v.findings) ? (v as unknown as Report) : null; },
  'accounts:watch': (raw) => { const v = json(raw); return record(v) ? { on: !!v.on, chosen: !!v.chosen } : null; },
  'accounts:notify': (raw) => { const v = json(raw); return record(v) ? { on: !!v.on } : null; },
  'accounts:panel': (raw) => { const v = json(raw); return record(v) ? { open: !!v.open } : null; },
  'accounts:login': (raw) => { const v = json(raw); return record(v) ? { saved: !!v.saved } : null; },
  'accounts:logins': (raw) => parseLogins(raw),
  'accounts:sheet-pin': (raw) => {
    const v = json(raw);
    if (!record(v)) return null;
    // the whole id never crosses, even if a longer value came
    return (v.waiting === 'ask' || v.waiting === 'declined') && typeof v.tail === 'string' ? { waiting: v.waiting, tail: v.tail.slice(-7) } : { waiting: null };
  },
  'accounts:notice': (raw) => readNotice(json(raw)),
  'accounts:notice-log': (raw) => parseNoticeLog(raw),
  'accounts:action-log': (raw) => parseActionLog(raw),
  'accounts:sheets': (raw) => parseSignal(raw),
  'accounts:token-rejected': (raw) => parseRejected(raw),
};
const isScriptType = (t: unknown): t is ScriptType => typeof t === 'string' && Object.prototype.hasOwnProperty.call(readers, t);

/** the message a script payload travels in */
export const scriptMessage = <K extends ScriptType>(type: K, payload: ScriptPayloads[K]): { type: K; json: string } => ({ type, json: JSON.stringify(payload) });

/** script side: a typed payload to the viewer */
export function postToViewer<K extends ScriptType>(type: K, payload: ScriptPayloads[K]): void {
  window.postMessage(scriptMessage(type, payload), location.origin);
}

/** script side: a JSON string kept in the script's storage, as is; nothing is posted when there is none */
export function postRawToViewer(type: ScriptType, json: unknown): void {
  if (typeof json === 'string') window.postMessage({ type, json }, location.origin);
}

/** viewer side: a message of the script, checked; null for anything else (another type, no JSON text, a wrong shape) */
export function readScriptMessage(data: unknown): ScriptMessage | null {
  if (!record(data) || !isScriptType(data.type) || typeof data.json !== 'string') return null;
  const type = data.type;
  const payload = readers[type](data.json);
  return payload === null ? null : ({ type, payload } as ScriptMessage);
}

/** viewer side: a message to the script */
export function postToScript(m: ViewerMessage): void {
  window.postMessage(m, location.origin);
}

/** script side: a message of the viewer, checked; null for anything else */
export function readViewerMessage(data: unknown): ViewerMessage | null {
  if (!record(data)) return null;
  const d = data;
  const on = typeof d.on === 'boolean' ? d.on : null;
  switch (d.type) {
    case 'accounts:hello':
    case 'accounts:request':
    case 'accounts:forget':
    case 'accounts:notice-log-clear':
      return { type: d.type };
    case 'accounts:command': return d.mode === 'sync' ? { type: d.type, mode: 'sync' } : null;
    case 'accounts:google': return typeof d.json === 'string' ? { type: d.type, json: d.json } : null;
    case 'accounts:opened': return isSite(d.site) ? { type: d.type, site: d.site } : null;
    case 'accounts:watch-set':
    case 'accounts:notify-set':
    case 'accounts:panel-set':
      return on === null ? null : { type: d.type, on };
    // an empty user or password passes the check: the script saves nothing then, but still answers with the logins
    case 'accounts:login-set': return isSite(d.site) && typeof d.user === 'string' && typeof d.pass === 'string' ? { type: d.type, site: d.site, user: d.user, pass: d.pass } : null;
    case 'accounts:login-forget': return isSite(d.site) ? { type: d.type, site: d.site } : null;
    case 'accounts:lang': return d.lang === 'en' || d.lang === 'ru' ? { type: d.type, lang: d.lang } : null;
    case 'accounts:login-auto': return isSite(d.site) && on !== null ? { type: d.type, site: d.site, on } : null;
    // symbols only, at most FEEDLESS_MAX, each a ticker's letters, digits, dot, dash or slash: anything else is refused
    case 'accounts:feedless': return Array.isArray(d.symbols) && d.symbols.length <= FEEDLESS_MAX && d.symbols.every((s) => typeof s === 'string' && TICKER.test(s)) ? { type: d.type, symbols: (d.symbols as string[]).slice().sort() } : null;
    default: return null;
  }
}
