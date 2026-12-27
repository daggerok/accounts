/// <reference lib="esnext" />
// The daily closes of every ticker of the transactions (plan personal-perf-columns, PR 2, owner answer Q4 a): the total
// return columns of the periods after All need the close of the period's base day, of a sold ticker and of the day
// shares moved in. The userscript reads them once a day from Fidelity's price history (userscript/closes-sync.ts, the
// same read-only GET as the ranges, shared/chart.ts), keeps them under CLOSES_KEY and writes the tab
// fidelity_price_closes; the viewer reads that tab back. Closes are split-adjusted as Fidelity gives them: a top-up whose
// overlap with the stored closes differs (`adjusted`) reads the symbol again in full, so the stored closes stay adjusted
// as of the last read. Framework-free, pure
import { BENCHMARK, askable } from './beta';
import { addDays, dayNumber } from './dates';
import type { Position } from './model';
import type { Txn } from './transactions';

/** one symbol: `days` are offsets in calendar days from `from`, ascending; closes rounded to 4 decimals. `from` is the day
 *  of the first bar, or the earlier day a full read asked from when Fidelity has no bars that old (`coveredSince`) */
export interface SymbolCloses { from: string; asOf: string; days: number[]; closes: number[] }
/** asked: symbol -> the day Fidelity last had no bars for it */
export interface ClosesStore { version: 1; at: string; symbols: Record<string, SymbolCloses>; asked: Record<string, string> }

/** a stored symbol is asked again this many days after Fidelity had no bars for it */
export const CLOSES_ASK_AGAIN_DAYS = 7;
/** a tracked symbol starts this many days before its first row and, sold, ends this many days after its last one */
export const CLOSES_SLACK_DAYS = 10;
/** a held symbol has closes from at least this many calendar days back, for the 200 day average of Find the Dip however
 *  recent the buy: 300 calendar days are about 214 weekdays, about 205 trading days after the holidays */
export const CLOSES_HELD_DAYS = 300;
/** the furthest back a close stands for a day with no bar of its own (a weekend, a holiday) */
export const CLOSE_MAX_BACK = 7;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const offset = (from: string, day: string): number => Math.round(dayNumber(day) - dayNumber(from));

/** a ticker as written in the rows and the positions, without the marks Fidelity puts after it (`DEMO*`) */
export const closeSymbol = (s: string): string => s.trim().replace(/\*+$/, '');

/** the bars of a packed series, oldest first */
export function barsOf(c: SymbolCloses): Array<{ date: string; close: number }> {
  return c.days.map((d, i) => ({ date: addDays(c.from, d), close: c.closes[i]! }));
}

/** the bars packed: null without a usable bar; a day given twice keeps its last close */
export function packCloses(bars: ReadonlyArray<{ date: string; close: number }>): SymbolCloses | null {
  const byDay = new Map<string, number>();
  bars.forEach((b) => { if (ISO.test(b.date) && Number.isFinite(b.close) && b.close > 0) byDay.set(b.date, round4(b.close)); });
  const days = Array.from(byDay.keys()).sort();
  if (!days.length) return null;
  const from = days[0]!;
  return { from, asOf: days[days.length - 1]!, days: days.map((d) => offset(from, d)), closes: days.map((d) => byDay.get(d)!) };
}

/** the last bar on or before `day`, at most `maxBack` days back; null before the first bar or past the gap */
export function closeOn(c: SymbolCloses | undefined, day: string, maxBack = CLOSE_MAX_BACK): { date: string; close: number } | null {
  if (!c || !c.days.length || !ISO.test(day)) return null;
  const at = offset(c.from, day);
  // the last index whose offset is at most `at` (binary search, the offsets ascend)
  let lo = 0;
  let hi = c.days.length - 1;
  if (c.days[0]! > at) return null;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (c.days[mid]! <= at) lo = mid; else hi = mid - 1;
  }
  if (at - c.days[lo]! > maxBack) return null;
  return { date: addDays(c.from, c.days[lo]!), close: c.closes[lo]! };
}

/**
 * the series of a read that asked from `asked`: when its first bar is more than the slack later, Fidelity has nothing
 * older (listed recently), so `from` keeps the asked day, the days shifted, and closesPlan does not read it in full again
 */
export function coveredSince(c: SymbolCloses, asked: string): SymbolCloses {
  if (c.from <= addDays(asked, CLOSES_SLACK_DAYS)) return c;
  const shift = offset(asked, c.from);
  return { ...c, from: asked, days: c.days.map((d) => d + shift) };
}

/** the stored bars before the fresh series starts, then the fresh series; a `from` earlier than the first bar stays */
export function mergeCloses(prev: SymbolCloses | undefined, fresh: SymbolCloses): SymbolCloses {
  if (!prev) return fresh;
  const before = barsOf(prev).filter((b) => b.date < fresh.from);
  const merged = before.length ? packCloses(before.concat(barsOf(fresh)))! : fresh;
  return coveredSince(merged, prev.from);
}

/** a day both series have differs by more than 0.1%: Fidelity adjusted its closes (a split) since the stored read */
export function adjusted(prev: SymbolCloses | undefined, fresh: SymbolCloses): boolean {
  if (!prev) return false;
  const stored = new Map(barsOf(prev).map((b) => [b.date, b.close] as const));
  return barsOf(fresh).some((b) => {
    const p = stored.get(b.date);
    return p !== undefined && Math.abs(b.close - p) > p * 0.001;
  });
}

export interface Tracked { symbol: string; from: string; until: string }

/**
 * every askable symbol (shared/beta.ts) that is not a core symbol and has a row with quantity not 0 or a position:
 * sold: from = its earliest such row minus 10 days, until = its last row day plus 10 days; held: until = today, from =
 * the earlier of that and today minus CLOSES_HELD_DAYS (a position with no row: today minus CLOSES_HELD_DAYS). Held: a position, or the rows' shares do not add up to 0. The index SPY (BENCHMARK,
 * the S&P 500 beside Portfolio TWR on Metrics) is always tracked, held or not: from 10 days before the earliest row of
 * any ticker (a position-less book: today minus 10 days) to today
 */
export function trackedSymbols(rows: readonly Txn[], positions: readonly Position[], today: string): Tracked[] {
  const core = new Set(positions.filter((p) => p.kind === 'core').map((p) => closeSymbol(p.symbol)));
  const held = new Set(positions.filter((p) => p.kind === 'position').map((p) => closeSymbol(p.symbol)).filter((s) => askable(s) && !core.has(s)));
  const seen = new Map<string, { first: string; last: string; qty: number }>();
  rows.forEach((r) => {
    if (r.cancelled || !r.qty || !ISO.test(r.date)) return;
    const s = closeSymbol(r.symbol);
    if (!askable(s) || core.has(s)) return;
    const cur = seen.get(s);
    if (!cur) seen.set(s, { first: r.date, last: r.date, qty: r.qty });
    else { if (r.date < cur.first) cur.first = r.date; if (r.date > cur.last) cur.last = r.date; cur.qty += r.qty; }
  });
  const out: Tracked[] = [];
  const heldFrom = addDays(today, -CLOSES_HELD_DAYS);
  seen.forEach((v, symbol) => {
    const holds = held.has(symbol) || Math.abs(v.qty) > 1e-6;
    const from = addDays(v.first, -CLOSES_SLACK_DAYS);
    out.push({ symbol, from: holds && heldFrom < from ? heldFrom : from, until: holds ? today : addDays(v.last, CLOSES_SLACK_DAYS) });
  });
  held.forEach((symbol) => { if (!seen.has(symbol)) out.push({ symbol, from: heldFrom, until: today }); });
  const firstDay = rows.reduce((m, r) => (!r.cancelled && ISO.test(r.date) && r.date < m ? r.date : m), today);
  const index = { symbol: BENCHMARK, from: addDays(firstDay, -CLOSES_SLACK_DAYS), until: today };
  const at = out.findIndex((t) => t.symbol === BENCHMARK);
  if (at >= 0) out[at] = index; else out.push(index);
  return out.sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
}

/** the last workday (Monday to Friday) on or before `day` */
export function workdayOnOrBefore(day: string): string {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return dow === 0 ? addDays(day, -2) : dow === 6 ? addDays(day, -1) : day;
}

export interface ClosesAsk { full: Tracked[]; topUp: Tracked[] }

/**
 * full: no stored series, or its `from` is after the tracked one (plus the slack: a `from` on a weekend has no bar, so
 * the series starting a few days later is not read in full every day; a held `from` moves forward with today, so a series
 * that reached it once stays enough); topUp: stored and its asOf is before the day it
 * should reach: the last workday before today while held, else the last row day (a sold ticker's `until` minus the
 * slack, a trading day); a symbol in `asked` under 7 days ago is in neither
 */
export function closesPlan(store: ClosesStore | null, tracked: readonly Tracked[], today: string): ClosesAsk {
  const full: Tracked[] = [];
  const topUp: Tracked[] = [];
  const lastWorkday = workdayOnOrBefore(addDays(today, -1));
  tracked.forEach((t) => {
    const askedOn = store?.asked[t.symbol];
    if (askedOn && dayNumber(today) - dayNumber(askedOn) < CLOSES_ASK_AGAIN_DAYS) return;
    const c = store?.symbols[t.symbol];
    if (!c || c.from > addDays(t.from, CLOSES_SLACK_DAYS)) { full.push(t); return; }
    const reach = t.until < lastWorkday ? addDays(t.until, -CLOSES_SLACK_DAYS) : lastWorkday;
    if (c.asOf < reach) topUp.push(t);
  });
  return { full, topUp };
}

/** a series as stored or read back from the sheet: a broken one is null */
export function cleanSeries(raw: unknown): SymbolCloses | null {
  const c = raw as Partial<SymbolCloses> | null;
  if (!c || typeof c.from !== 'string' || !ISO.test(c.from) || !Array.isArray(c.days) || !Array.isArray(c.closes) || !c.days.length || c.days.length !== c.closes.length) return null;
  const days = c.days as unknown[];
  const closes = c.closes as unknown[];
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const v = closes[i];
    if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || (i > 0 && d <= (days[i - 1] as number))) return null;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  }
  const from = c.from;
  return { from, asOf: addDays(from, days[days.length - 1] as number), days: days as number[], closes: closes as number[] };
}

/** the stored copy (CLOSES_KEY): JSON or the object; null when it is not one; a broken series or ask is left out */
export function parseClosesStore(json: unknown): ClosesStore | null {
  try {
    const s = (typeof json === 'string' ? JSON.parse(json) : json) as Partial<ClosesStore> | null;
    if (!s || s.version !== 1 || typeof s.at !== 'string' || !s.symbols || typeof s.symbols !== 'object') return null;
    const symbols: Record<string, SymbolCloses> = {};
    Object.keys(s.symbols).forEach((k) => { const c = cleanSeries(s.symbols![k]); if (c) symbols[k] = c; });
    const asked: Record<string, string> = {};
    const a = s.asked && typeof s.asked === 'object' ? s.asked : {};
    Object.keys(a).forEach((k) => { const d = (a as Record<string, unknown>)[k]; if (typeof d === 'string' && ISO.test(d)) asked[k] = d; });
    return { version: 1, at: s.at, symbols, asked };
  } catch {
    return null;
  }
}

/** the same symbols, series and asks (the run time left out): nothing to store again */
export function sameCloses(a: ClosesStore | null, b: ClosesStore): boolean {
  return !!a && JSON.stringify([a.symbols, a.asked]) === JSON.stringify([b.symbols, b.asked]);
}
