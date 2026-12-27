/// <reference lib="esnext" />
// The dividend history of a ticker as Fidelity's research page lists it: every dividend of about 10 years with its ex
// date, pay date, amount per share and type (Regular, Special), for the Type filter of the Dividend calendar (owner
// 2026-12-27). Public market data, nothing of the owner in it. The userscript reads it once a week a symbol
// (userscript/dividend-history-sync.ts), keeps it under DIVIDEND_HISTORY_KEY and writes the tab
// fidelity_dividend_history; the viewer reads that tab back. Seen live 2026-12-27: the POST answers 403 without the
// X-CSRF-TOKEN header, whose value the GET answers as `csrfToken`. Framework-free, pure
import { askable } from './beta';
import { closeSymbol } from './closes';
import type { Finding } from './contract';
import { addDays, dayNumber } from './dates';
import type { Position } from './model';
import { isoDate } from './parse';
import { isIncome, isInterest, type Txn } from './transactions';

export const DIVIDEND_TOKEN_URL = '/prgw/digital/research/api/tokens';
export const DIVIDEND_HISTORY_URL = '/prgw/digital/research/api/dividend-history';
export const DIVIDEND_POSTS_PER_RUN = 40; // symbols of one run, the rest waits for the next one (every 5 minutes)
export const DIVIDEND_GAP_MS = 250;
/** a symbol is read again after this many days, sooner only when a dividend of it posted that the stored rows lack */
export const DIVIDEND_READ_DAYS = 7;
/** how many days after its pay date Fidelity may post a payment (the "as of" day of the history, seen up to 5) */
export const POST_SHIFT_DAYS = 5;

/** one dividend; `type` is Fidelity's own word (Regular, Special, whatever else comes) */
export interface DividendRow { exDate: string; payDate: string; amount: number; type: string }
/** newest first per symbol */
export type DividendHistory = Record<string, DividendRow[]>;
/** read: symbol -> the day of its last good answer (an empty one too); tried: symbol -> the day it was last asked;
 *  stopped: the day a run was given up (no token, a refusal, several failures in a row) */
export interface DividendStore { version: 1; at: string; symbols: DividendHistory; read: Record<string, string>; tried: Record<string, string>; stopped?: string }

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** the request token of the tokens answer, null when it is not there */
export function parseToken(raw: unknown): string | null {
  const t = isObj(raw) ? raw.csrfToken : null;
  return typeof t === 'string' && t !== '' ? t : null;
}

/** the answer for one symbol: its rows, newest first; null with a problem when the answer has another shape */
export function parseDividendHistory(raw: unknown, symbol: string): { rows: DividendRow[] | null; problems: Finding[] } {
  const fail = (problem: string) => ({ rows: null, problems: [{ id: 'dividend-history-shape', level: 'error' as const, problem }] });
  if (!isObj(raw) || !Array.isArray(raw.dividends)) return fail('no dividends list in the dividend history answer');
  const mine = (raw.dividends as unknown[]).find((d) => isObj(d) && d.symbol === symbol) as Record<string, unknown> | undefined;
  if (!mine) return raw.dividends.length ? fail('the dividend history answer is of another symbol') : { rows: [], problems: [] };
  const list = mine.history;
  if (list === undefined || list === null) return mine.paysDividends === true ? fail('no history list of a symbol that pays dividends') : { rows: [], problems: [] };
  if (!Array.isArray(list)) return fail('the dividend history is not a list');
  const rows: DividendRow[] = [];
  list.forEach((h: unknown) => {
    if (!isObj(h)) return;
    const exDate = isoDate(h.exDate) ?? '';
    const payDate = isoDate(h.pmtDate);
    const amount = typeof h.amt === 'string' || typeof h.amt === 'number' ? Number(String(h.amt).replace(/[$,\s]/g, '')) : NaN;
    // a dividend with no pay date yet, or no amount, matches no payment
    if (payDate && Number.isFinite(amount) && amount > 0) rows.push({ exDate, payDate, amount, type: typeof h.typeDes === 'string' ? h.typeDes.trim() : '' });
  });
  if (list.length && !rows.length) return fail(`none of the ${list.length} dividends has a pay date and an amount`);
  return { rows: newestFirst(rows), problems: [] };
}

const newestFirst = (rows: readonly DividendRow[]): DividendRow[] => rows.slice().sort((a, b) => (a.payDate === b.payDate ? 0 : a.payDate < b.payDate ? 1 : -1));

/** the fresh rows and the stored ones older than all of them (Fidelity lists about 10 years); an empty answer keeps the stored rows */
export function mergeDividends(old: readonly DividendRow[] | undefined, fresh: readonly DividendRow[]): DividendRow[] {
  if (!old?.length) return fresh.slice();
  if (!fresh.length) return old.slice();
  const first = fresh[fresh.length - 1]!.payDate;
  return fresh.concat(old.filter((r) => r.payDate < first));
}

/** the rows a payment posted on `day` (or `traded`, its "as of" day) can be: those of its own pay date, else of the nearest pay date up to POST_SHIFT_DAYS before the posting */
export function rowsPaidOn(rows: readonly DividendRow[] | undefined, day: string, traded?: string): DividendRow[] {
  if (!rows?.length) return [];
  const on = (d: string): DividendRow[] => rows.filter((r) => r.payDate === d);
  if (traded) { const own = on(traded); if (own.length) return own; }
  const same = on(day);
  if (same.length) return same;
  const first = addDays(day, -POST_SHIFT_DAYS);
  const near = rows.reduce((m, r) => (r.payDate < day && r.payDate >= first && r.payDate > m ? r.payDate : m), '');
  return near ? on(near) : [];
}

export interface DividendSymbol { symbol: string; posted: Array<{ date: string; traded?: string }> }

/** every askable symbol held now or with a dividend in the transactions (the calendar goes back to the first one), the cash core left out, with the days its dividends posted */
export function dividendSymbols(rows: readonly Txn[], positions: readonly Position[]): DividendSymbol[] {
  const core = new Set(positions.filter((p) => p.kind === 'core').map((p) => closeSymbol(p.symbol)));
  const by = new Map<string, DividendSymbol>();
  const of = (s: string): DividendSymbol | null => {
    const symbol = closeSymbol(s);
    if (!askable(symbol) || core.has(symbol)) return null;
    let cur = by.get(symbol);
    if (!cur) { cur = { symbol, posted: [] }; by.set(symbol, cur); }
    return cur;
  };
  positions.forEach((p) => { if (p.kind === 'position') of(p.symbol); });
  rows.forEach((t) => { if (isIncome(t) && !isInterest(t)) of(t.symbol)?.posted.push({ date: t.date, traded: t.traded }); });
  return Array.from(by.values()).sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
}

/**
 * the symbols to ask now: never read, read DIVIDEND_READ_DAYS ago, or a dividend posted on or after the day of the last
 * read that no stored row covers; none asked twice on one day, none at all on the day a run was given up. New ones first
 */
export function dividendsToRead(store: DividendStore | null, wanted: readonly DividendSymbol[], today: string): string[] {
  if (store?.stopped === today) return [];
  const fresh: string[] = [];
  const again: string[] = [];
  wanted.forEach(({ symbol, posted }) => {
    if (store?.tried[symbol] === today) return;
    const read = store?.read[symbol];
    if (!read) { fresh.push(symbol); return; }
    const old = dayNumber(today) - dayNumber(read) >= DIVIDEND_READ_DAYS;
    if (old || posted.some((p) => p.date >= read && !rowsPaidOn(store!.symbols[symbol], p.date, p.traded).length)) again.push(symbol);
  });
  return fresh.concat(again);
}

// ---- the stored copy and the sheet cell

/** a dividend in the sheet cell: [ex date, pay date, amount per share, type] */
export type DividendCell = [string, string, number, string];
export const toCells = (rows: readonly DividendRow[]): DividendCell[] => rows.map((r) => [r.exDate, r.payDate, r.amount, r.type]);
/** the rows of a cell; a broken one is left out */
export function fromCells(cells: unknown): DividendRow[] {
  if (!Array.isArray(cells)) return [];
  const out: DividendRow[] = [];
  cells.forEach((c: unknown) => {
    if (!Array.isArray(c)) return;
    const [exDate, payDate, amount, type] = c as unknown[];
    if (typeof payDate === 'string' && ISO.test(payDate) && typeof amount === 'number' && amount > 0) out.push({ exDate: typeof exDate === 'string' ? exDate : '', payDate, amount, type: typeof type === 'string' ? type : '' });
  });
  return newestFirst(out);
}

/** the stored copy: JSON or the object; null when it is not one, a broken row or day is left out */
export function parseDividendStore(input: unknown): DividendStore | null {
  try {
    const s = (typeof input === 'string' ? JSON.parse(input) : input) as unknown;
    if (!isObj(s) || s.version !== 1 || typeof s.at !== 'string' || !isObj(s.symbols)) return null;
    const from = s.symbols;
    const symbols: DividendHistory = {};
    Object.keys(from).forEach((k) => {
      const list = from[k];
      const rows = Array.isArray(list) ? fromCells(toCells(list.filter(isObj) as unknown as DividendRow[])) : [];
      if (rows.length) symbols[k] = rows;
    });
    const days = (x: unknown): Record<string, string> => {
      const out: Record<string, string> = {};
      if (isObj(x)) Object.keys(x).forEach((k) => { const d = x[k]; if (typeof d === 'string' && ISO.test(d)) out[k] = d; });
      return out;
    };
    const store: DividendStore = { version: 1, at: s.at, symbols, read: days(s.read), tried: days(s.tried) };
    if (typeof s.stopped === 'string') store.stopped = s.stopped;
    return store;
  } catch {
    return null;
  }
}
