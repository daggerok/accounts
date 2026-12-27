/// <reference lib="esnext" />
// The TR columns of Positions (owner 2026-12-14: "we must implement my perf which should calc correctly including my
// buyings, I want to see facts, not theoretical future returns"; plan personal-perf-columns, sections 3 and 7.1): the
// owner's own total return per ticker and period from his transactions. A buy and a sale move money in and out of the
// ticker, a dividend is a result (also when it is reinvested, then the reinvestment is a buy), shares moved with no money
// count at the close of their move day. The current holding starts at the first buy of the shares held now; a period
// longer than the holding gives the number of All (the clamp). The percent is Modified Dietz over the money from
// outside the ticker. Pure: no date rule of a period lives here, trBaseDay asks shared/history.ts periodBefore. Shares
// that came from a merger keep the rows of the security they replaced (plan tr-mergers-link)
import type { Txn } from '../../shared/transactions';
import type { Position } from '../../shared/model';
import { closeOn, closeSymbol, workdayOnOrBefore, type ClosesStore, type SymbolCloses } from '../../shared/closes';
import { BENCHMARK } from '../../shared/beta';
import { rangeTickers } from '../../shared/price-ranges';
import { addDays } from '../../shared/dates';
import { ALL_PERIODS, dayGap, dietzWeight, periodBefore } from '../../shared/history';
import { isFlow, isShareTransfer } from './invested';
import type { Flow } from './pnl';
import { xirr, type Xirr } from './xirr';

const TR_SET = ['WTD', '1W', 'MTD', '1M', 'QTD', '1Q', '6MTD', '6M', '9MTD', '3Q', 'YTD', '1Y', '2Y', '3Y', '5Y', '10Y', 'All'] as const;
export type TrPeriod = (typeof TR_SET)[number];
/** the periods of the TR columns: Summary's own list and order (shared/history.ts ALL_PERIODS), 17 of them */
export const TR_PERIODS: readonly TrPeriod[] = ALL_PERIODS.filter((p): p is TrPeriod => (TR_SET as readonly string[]).indexOf(p) >= 0);
/** the periods Holdings performance asks for besides those of the columns (owner 2026-12-22) */
export type TrSpan = TrPeriod | '2D' | '3D' | '2W' | '3W' | '2M' | '4M';
/** the trading days of a 2D or a 3D, null for a calendar period */
export const trDays = (period: TrSpan): number | null => (/^\d+D$/.test(period) ? Number(period.slice(0, -1)) : null);
/**
 * The trading day `n` before the last one on or before `today`, that one counted as under way. A weekday without a bar
 * inside the stored closes of the index (`index`, SPY) was a holiday; outside them every weekday counts, there is no
 * market calendar here
 */
export function tradingDayBack(today: string, n: number, index?: SymbolCloses): string {
  const open = (day: string): boolean => workdayOnOrBefore(day) === day && !(index && day >= index.from && day <= index.asOf && !closeOn(index, day, 0));
  let day = today;
  while (!open(day)) day = addDays(day, -1);
  for (let i = 0; i < n; i++) do day = addDays(day, -1); while (!open(day));
  return day;
}
/** the base day of a period: the day before Summary's start day (periodBefore); for 2D and 3D that many trading days back; '' for All */
export function trBaseDay(period: TrSpan, today: string, index?: SymbolCloses): string {
  const n = trDays(period);
  return period === 'All' ? '' : n !== null ? tradingDayBack(today, n, index) : addDays(periodBefore(period, today), -1);
}
export type TrRowKind = 'trade' | 'reinvest' | 'income' | 'inkind' | 'mergerOut' | 'mergerIn' | 'split' | 'corporate' | 'none';
/** the codes of rows that move shares with no money besides ZZ BY and ZZ SL TFR: [category, subcategory, mnemonic]
 *  (plan section 6.3, decision rule D3) */
export const TR_MOVE_CODES: ReadonlyArray<readonly [string, string, string]> = [];
/** the days the two rows of a pair may be apart (plan section 6.3, decision rule D2) */
export const TR_PAIR_DAYS = 3;
// a share count this close to zero is zero
const ZERO = 0.00005;
// the rows may miss the shares held by this much before the cell says qty
const QTY_SLACK = 0.002;

/** shares moved with no money: isShareTransfer, or not cancelled, quantity not 0, net 0 and a code of TR_MOVE_CODES */
export function trIsMove(t: Txn): boolean {
  return isShareTransfer(t) || (!t.cancelled && t.qty !== 0 && t.net === 0 && TR_MOVE_CODES.some(([c, s, m]) => t.cat === c && t.sub === s && t.mnemonic === m));
}

// a merger row of Fidelity: [category, subcategory, mnemonic] (plan tr-mergers-link, section 2 fact 5)
const isMergerRow = (t: Txn): boolean => t.cat === 'IA' && t.sub === 'MR' && t.mnemonic === 'MER';
// a stock split as Fidelity lists it: a distribution of shares with no money (plan tr-mergers-link, section 2 fact 2)
const isSplitRow = (t: Txn): boolean => t.cat === 'IA' && t.sub === 'DS' && t.mnemonic === 'DST' && t.qty > 0 && t.net === 0;
const MER_FROM = /\bMER FROM ([0-9A-Z]{9})#REOR/;
/** the cusip of the security a merger in-row replaced, read from its text 'MERGER MER FROM 000000000#REOR ...'; null for any other text */
export const trMergerFrom = (t: Pick<Txn, 'desc'>): string | null => MER_FROM.exec(t.desc)?.[1] ?? null;

/** section 3.1 of plan personal-perf-columns and 4.1 of plan tr-mergers-link, the first line of the table that fits:
 *  cancelled or isFlow -> 'none', trIsMove -> 'inkind', mergerOut, mergerIn, then trade, reinvest, income, split, corporate,
 *  else 'none' */
export function trRowKind(t: Txn): TrRowKind {
  if (t.cancelled || isFlow(t)) return 'none';
  if (trIsMove(t)) return 'inkind';
  if (isMergerRow(t) && t.qty < 0) return 'mergerOut';
  if (isMergerRow(t) && t.qty > 0 && t.net === 0) return 'mergerIn';
  if (t.qty !== 0 && t.net !== 0) return t.cat === 'DV' ? 'reinvest' : 'trade';
  if (t.qty === 0 && t.net !== 0) return 'income';
  if (isSplitRow(t)) return 'split';
  if (t.qty !== 0 && t.net === 0) return 'corporate';
  return 'none';
}

/** the change of the shares: -|qty| for a ZZ SL TFR row, else qty */
export const trDq = (t: Txn): number => (t.cat === 'ZZ' && t.sub === 'SL' && t.mnemonic === 'TFR' ? -Math.abs(t.qty) : t.qty);

/** a symbol as the ledger keys it: trimmed, trailing * dropped (the same key the daily closes are kept under) */
export const trSymbol = closeSymbol;
/** the ledger key of a row: its symbol, and with no symbol '#' + its cusip; '' when it has neither */
export const trKey = (t: Pick<Txn, 'symbol' | 'cusip'>): string => trSymbol(t.symbol) || (t.cusip ? `#${t.cusip.trim()}` : '');

/** trKey -> its rows that are not 'none', oldest first (the order of the store kept inside a day); a row whose key
 *  is '' is in no ledger. The chain (plan tr-mergers-link section 4.2): a ticker whose merger in-rows name an old cusip
 *  also takes the rows of every other key that carries that cusip, the old rows first inside a day; one step deep, and
 *  the '#' keys keep their own lists */
export function trIndex(rows: readonly Txn[]): Map<string, Txn[]> {
  const out = new Map<string, Txn[]>();
  const keysOf = new Map<string, string[]>();
  rows.forEach((t) => {
    const key = trKey(t);
    if (!key || trRowKind(t) === 'none') return;
    const list = out.get(key);
    if (list) list.push(t); else out.set(key, [t]);
    const cusip = (t.cusip ?? '').trim();
    if (!cusip) return;
    const keys = keysOf.get(cusip);
    if (!keys) keysOf.set(cusip, [key]); else if (keys.indexOf(key) < 0) keys.push(key);
  });
  out.forEach((list, key) => { out.set(key, oldestFirst(list, (t) => t.date)); });
  const chained = new Map<string, Txn[]>();
  out.forEach((list, key) => {
    if (key.charAt(0) === '#') return;
    const oldKeys: string[] = [];
    list.forEach((t) => {
      if (trRowKind(t) !== 'mergerIn') return;
      const from = trMergerFrom(t);
      if (from) (keysOf.get(from) ?? []).forEach((k) => { if (k !== key && oldKeys.indexOf(k) < 0) oldKeys.push(k); });
    });
    if (!oldKeys.length) return;
    const old = oldKeys.reduce<Txn[]>((acc, k) => acc.concat(out.get(k) ?? []), []);
    chained.set(key, oldestFirst(old.concat(list), (t) => t.date));
  });
  chained.forEach((list, key) => { out.set(key, list); });
  return out;
}
// by day, the order of the store kept inside a day
function oldestFirst<T>(list: readonly T[], day: (x: T) => string): T[] {
  return list.map((x, i) => ({ x, i })).sort((a, b) => (day(a.x) < day(b.x) ? -1 : day(a.x) > day(b.x) ? 1 : a.i - b.i)).map((y) => y.x);
}

/** the close of the last trading day on or before `day`, at most `maxBack` (7) days back; null when unknown. `index`: the
 *  stored closes of SPY, whose days are the trading days. `trusted`: false when
 *  the ticker has closes that disagree with its buy prices (closesTrusted), so a missing close says so (why 'untrusted') */
export type CloseOn = ((symbol: string, day: string, maxBack?: number) => number | null) & { trusted?: (symbol: string) => boolean; index?: SymbolCloses };

/** the stored daily closes of a ticker (shared/closes.ts, the tab fidelity_price_closes): under its own spelling or one
 *  of its rangeTickers spellings (BRKB -> BRK-B); undefined when none is stored */
export function trSeries(store: ClosesStore | null, symbol: string): SymbolCloses | undefined {
  if (!store) return undefined;
  const name = rangeTickers(trSymbol(symbol)).find((n) => !!store.symbols[n]);
  return name ? store.symbols[name] : undefined;
}
// a close this far from the trade prices, as the median over the buys, is not the price history of these shares
const TRUST_GAP = 0.03;
// fewer buys with a bar of their own day than this: too few to judge, the closes are taken
const TRUST_MIN_BUYS = 3;
/**
 * PR 3 of plan personal-perf-columns (section 9): the closes of a ticker are trusted unless they disagree with the
 * owner's own buy prices. The buys (trade rows of the ticker's own key, `symbol` or else the key of the last row, that add shares at a price above 0) dated after
 * its last split or other corporate row, each with a bar exactly on its day: under 3 of them -> true; else true when the
 * median of |close / price - 1| is 0.03 or less. So a price history that is dividend-adjusted, or not yet adjusted for a
 * split, gives "--", never a wrong start value
 */
export function closesTrusted(rows: readonly Txn[] | undefined, c: SymbolCloses, symbol?: string): boolean {
  const list = rows ?? [];
  // a ticker's ledger may start with the rows of the security a merger replaced (trIndex): only its own rows count
  const key = symbol !== undefined ? trSymbol(symbol) : list.length ? trKey(list[list.length - 1]!) : '';
  const own = list.filter((t) => trKey(t) === key);
  const lastCorporate = own.reduce((d, t) => { const k = trRowKind(t); return (k === 'corporate' || k === 'split') && t.date > d ? t.date : d; }, '');
  const gaps: number[] = [];
  own.forEach((t) => {
    if (trRowKind(t) !== 'trade' || !(trDq(t) > 0) || !(t.price !== undefined && t.price > 0) || t.date <= lastCorporate) return;
    const bar = closeOn(c, t.date, 0);
    if (bar && bar.date === t.date) gaps.push(Math.abs(bar.close / t.price - 1));
  });
  if (gaps.length < TRUST_MIN_BUYS) return true;
  gaps.sort((a, b) => a - b);
  const mid = gaps.length >> 1;
  const median = gaps.length % 2 ? gaps[mid]! : (gaps[mid - 1]! + gaps[mid]!) / 2;
  return median <= TRUST_GAP;
}
/** the close of `symbol` on or before `day` from the stored daily closes (`index`: trIndex of the transactions); null
 *  when none is stored, the day is not covered or the closes are not trusted (closesTrusted) */
export function trustedClose(store: ClosesStore | null, index: Map<string, Txn[]>, symbol: string, day: string): number | null {
  return trCloseOn(store, index)(symbol, day);
}
/** the CloseOn of the TR cells over the stored daily closes: trustedClose, the trust worked out once per ticker */
export function trCloseOn(store: ClosesStore | null, index: Map<string, Txn[]>): CloseOn {
  const trust = new Map<string, boolean>();
  const trusted = (symbol: string): boolean => {
    const sym = trSymbol(symbol);
    const c = trSeries(store, sym);
    if (!c) return true;
    let ok = trust.get(sym);
    if (ok === undefined) { ok = closesTrusted(index.get(sym), c, sym); trust.set(sym, ok); }
    return ok;
  };
  const on = (symbol: string, day: string, maxBack?: number): number | null => {
    const c = trSeries(store, symbol);
    return c && trusted(symbol) ? closeOn(c, day, maxBack)?.close ?? null : null;
  };
  return Object.assign(on, { trusted, index: trSeries(store, BENCHMARK) });
}

/**
 * Rule P-A, the pairs of share moves between two accounts: oldest first, each move not yet paired takes the first later
 * one that is not paired, is in another account, moves the same shares the other way and is at most TR_PAIR_DAYS days
 * later. `dq`: trDq of the row. Both sides are in the map. Also Invested (app/invested.ts)
 */
export function trPairs<R extends { t: Txn; dq: number }>(rows: readonly R[]): Map<R, R> {
  const moves = oldestFirst(rows, (r) => r.t.date);
  const mate = new Map<R, R>();
  moves.forEach((a, i) => {
    if (mate.has(a)) return;
    for (let j = i + 1; j < moves.length; j++) {
      const b = moves[j]!;
      if (dayGap(a.t.date, b.t.date) > TR_PAIR_DAYS) break;
      if (mate.has(b) || b.t.account === a.t.account || trKey(b.t) !== trKey(a.t) || Math.abs(a.dq + b.dq) >= ZERO) continue;
      mate.set(a, b);
      mate.set(b, a);
      break;
    }
  });
  return mate;
}
/** the day both sides of a pair are priced at: the earlier one */
export const trPairDay = (a: { t: Txn }, b: { t: Txn }): string => (a.t.date < b.t.date ? a.t.date : b.t.date);

/** the rows of a ticker in a scope: those of `accounts`, dated on or before `today`; `all` holds the ticker's rows of
 *  EVERY account, the pairs of inkind rows (section 3.1) are found over all of them; a pair with both sides in the
 *  scope is dropped; an inkind row whose partner is outside it gets `pairDay`, the earlier day of the pair; an inkind
 *  row with no pair has no `pairDay`; a pair needs the same trKey on both sides; last, trMergers decides each merger */
export interface TrMerger { cusip: string; old: string; carried: boolean } // old: the old ticker when a row of the old security has a symbol, else ''
export interface TrRow { t: Txn; kind: Exclude<TrRowKind, 'none'>; dq: number; pairDay?: string; merger?: TrMerger; factor?: number }
export function trLedger(all: readonly Txn[] | undefined, accounts: ReadonlySet<string>, today: string): TrRow[] {
  // 1. every row of the ticker that counts, in the order of `all`
  const rows: TrRow[] = [];
  (all ?? []).forEach((t) => {
    if (t.date > today) return;
    const kind = trRowKind(t);
    if (kind === 'none') return;
    rows.push({ t, kind, dq: kind === 'income' ? 0 : trDq(t) });
  });
  // 2. rule P-A over the inkind rows of every account
  const mate = trPairs(rows.filter((r) => r.kind === 'inkind'));
  // 3. no groups: rule P-B is not built (plan section 6.3, D2). 4. the rows of the scope, a pair inside it dropped
  const scoped = rows.filter((r) => accounts.has(r.t.account)).reduce<TrRow[]>((out, r) => {
    const other = mate.get(r);
    if (!other) out.push(r);
    else if (!accounts.has(other.t.account)) out.push({ ...r, pairDay: trPairDay(r, other) });
    return out;
  }, []);
  // 5. the mergers: carried or fresh (plan tr-mergers-link section 4.3)
  // 6. the split factor of each share move (plan tr-mergers-link section 4.5)
  const splitsOf = new Map<string, TrSplit[]>();
  return trMergers(scoped, rows).map((r) => {
    if (r.kind !== 'inkind') return r;
    const key = trKey(r.t);
    let sp = splitsOf.get(key);
    if (!sp) { sp = trSplits(all, key, today); splitsOf.set(key, sp); }
    const factor = trSplitFactor(sp, r.pairDay ?? r.t.date);
    return factor === 1 ? r : { ...r, factor };
  });
}

/** a split of a ticker: ratio = shares after over shares before, 0 when it cannot be worked out */
export interface TrSplit { day: string; ratio: number }
/** section 4.5 of plan tr-mergers-link: for each day with a split row of the symbol's ledger (dated on or before
 *  `today`), ascending: ratio = (shares before + shares given) over shares before, the shares before counted over the
 *  accounts that have a split row that day (their rows dated before it); 0 when nothing was held */
export function trSplits(all: readonly Txn[] | undefined, symbol: string, today: string): TrSplit[] {
  const sym = trSymbol(symbol);
  const rows = (all ?? []).filter((t) => t.date <= today && trKey(t) === sym && trRowKind(t) !== 'none');
  const days = Array.from(new Set(rows.filter((t) => trRowKind(t) === 'split').map((t) => t.date))).sort();
  return days.map((day) => {
    const given = rows.filter((t) => t.date === day && trRowKind(t) === 'split');
    const accounts = new Set(given.map((t) => t.account));
    const before = rows.filter((t) => t.date < day && accounts.has(t.account)).reduce((s, t) => s + (trRowKind(t) === 'income' ? 0 : trDq(t)), 0);
    const add = given.reduce((s, t) => s + t.qty, 0);
    return { day, ratio: before > ZERO ? (before + add) / before : 0 };
  });
}
/** the product of the ratios of the splits dated after `day`; 1 when none */
export const trSplitFactor = (splits: readonly TrSplit[], day: string): number => splits.reduce((f, s) => (s.day > day ? f * s.ratio : f), 1);

const LEG_KINDS: ReadonlyArray<TrRow['kind']> = ['trade', 'reinvest', 'income', 'mergerOut', 'split'];
/** section 4.3 of plan tr-mergers-link: the merger in-rows of `scoped` grouped by the old cusip their text names. A
 *  group is carried when each in-row has a merger out-row of the same account and day in its leg (the rows of the old
 *  security in the scope), the leg holds only money rows and its shares sum to 0: every row stays and the in-rows get
 *  `merger`. Else it is fresh: the leg is dropped and each in-row becomes shares from outside (`inkind`) */
export function trMergers(scoped: readonly TrRow[], every: readonly TrRow[]): TrRow[] {
  const groups = new Map<string, TrRow[]>();
  scoped.forEach((r) => {
    if (r.kind !== 'mergerIn') return;
    const c = trMergerFrom(r.t) ?? '';
    const g = groups.get(c);
    if (g) g.push(r); else groups.set(c, [r]);
  });
  if (!groups.size) return scoped.slice();
  const drop = new Set<TrRow>();
  const mark = new Map<TrRow, TrMerger>();
  groups.forEach((ins, cusip) => {
    const own = ins.map((r) => trKey(r.t));
    const oldKeys: string[] = [];
    if (cusip) every.forEach((r) => {
      const k = trKey(r.t);
      if ((r.t.cusip ?? '').trim() === cusip && own.indexOf(k) < 0 && oldKeys.indexOf(k) < 0) oldKeys.push(k);
    });
    const leg = cusip ? scoped.filter((r) => ins.indexOf(r) < 0 && ((r.t.cusip ?? '').trim() === cusip || oldKeys.indexOf(trKey(r.t)) >= 0)) : [];
    const carried = !!cusip
      && ins.every((m) => leg.some((o) => o.kind === 'mergerOut' && o.t.account === m.t.account && o.t.date === m.t.date))
      && leg.every((r) => LEG_KINDS.indexOf(r.kind) >= 0)
      && Math.abs(leg.reduce((s, r) => s + r.dq, 0)) <= QTY_SLACK;
    if (!carried) leg.forEach((r) => drop.add(r));
    const merger: TrMerger = { cusip, old: oldKeys.find((k) => k.charAt(0) !== '#') ?? '', carried };
    ins.forEach((m) => mark.set(m, merger));
  });
  return scoped.filter((r) => !drop.has(r)).map((r) => {
    const m = mark.get(r);
    return !m ? r : m.carried ? { ...r, merger: m } : { ...r, kind: 'inkind' as const, merger: m };
  });
}

export type TrWhy = 'ok' | 'noRows' | 'qty' | 'uncovered' | 'corporate' | 'merger' | 'mergerPeriod' | 'inkind' | 'noClose' | 'untrusted' | 'noValue';
export interface TrCell {
  usd: number | null;      // rounded to cents
  pct: number | null;      // percent units, not rounded
  base: number | null;     // the base of the percent in dollars, not rounded
  from: string | null;     // H when clamped, else B
  clamped: boolean;
  why: TrWhy;
  day?: string;            // the day the tooltip names for corporate, merger, mergerPeriod, inkind, noClose, untrusted
  parts?: { start: number; value: number; bought: number; sold: number; income: number; reinvested: number; moved: number };
  merger?: TrMerger & { day: string }; // an ok cell: the last merger inside the period
  dividends?: number; // an ok cell: the dividends and interest received in the period, reinvested ones too, fees and other charges not counted
  rates?: TrRates; // an ok cell when the rates were asked for (the XIRR and TWR columns)
  held?: { shares: number; close: number }; // an ok cell not clamped: the shares at the end of the base day and its close, start = shares x close
}

export type TwrWhy = 'ok' | 'merger' | 'corporate' | 'noClose' | 'untrusted';
/** money: every flow of the period as xirr reads it, minus = put in, the value today last; twr: percent units over `days`, not a yearly rate; twrDay: the day the reason names */
export interface TrRates { money: Flow[]; xirr: Xirr | null; twr: number | null; twrWhy: TwrWhy; twrDay?: string; days: number }

const cents = (x: number): number => Math.round(x * 100) / 100;
const none = (why: TrWhy, more: { from?: string | null; clamped?: boolean; day?: string } = {}): TrCell =>
  ({ usd: null, pct: null, base: null, from: more.from ?? null, clamped: more.clamped ?? false, why, ...(more.day ? { day: more.day } : {}) });

export function totalReturn(a: { symbol: string; rows: readonly TrRow[]; qty: number | undefined; value: number | undefined; period: TrSpan; today: string; closeOn: CloseOn; splits?: readonly TrSplit[]; rates?: boolean }): TrCell {
  const { rows, value, period, today, closeOn } = a;
  const symbol = trSymbol(a.symbol);
  // 1. a value to start from, and rows that move shares
  if (typeof value !== 'number' || !Number.isFinite(value)) return none('noValue');
  if (!rows.some((r) => r.dq !== 0)) return none('noRows');
  // 2. the shares at the end of each day of the rows
  const days: Array<{ day: string; shares: number }> = [];
  let shares = 0;
  rows.forEach((r) => {
    shares += r.dq;
    const last = days[days.length - 1];
    if (last && last.day === r.t.date) last.shares = shares; else days.push({ day: r.t.date, shares });
  });
  if (days.some((d) => d.shares < -ZERO)) return none('uncovered');
  if (!(Math.abs((a.qty ?? 0) - shares) <= QTY_SLACK)) return none('qty');
  // 3. the holdings (section 3.2): H = the first day of the current one
  let H = '';
  days.forEach((d) => {
    if (Math.abs(d.shares) < ZERO) H = '';
    else if (!H && d.shares > ZERO) H = d.day;
  });
  if (!H) return none('qty');
  // 4. the base day and the clamp
  const B = trBaseDay(period, today, closeOn.index);
  const clamped = period === 'All' || B < H;
  const from = clamped ? H : B;
  // 5. the rows of the period
  const inside = rows.filter((r) => (clamped ? r.t.date >= H : r.t.date > B));
  // 6. a corporate row: no number until its kind is known, unless it only adds shares later in a clamped holding
  const first = rows.find((r) => r.dq !== 0 && r.t.date >= H);
  const corporate = inside.find((r) => (r.kind === 'corporate' && !(clamped && r.dq > 0 && r !== first)) || (r.kind === 'split' && r === first));
  if (corporate) return none('corporate', { from, clamped, day: corporate.t.date });
  // a merger row inside a period that is not clamped: the old shares have no start price (plan tr-mergers-link 4.4)
  const merged = clamped ? undefined : inside.find((r) => r.kind === 'mergerIn' || r.kind === 'mergerOut');
  if (merged) return none('mergerPeriod', { from, clamped, day: merged.t.date });
  // a split whose ratio cannot be worked out: no number, the day of the first such split (or the row's day)
  const badSplit = (a.splits ?? []).find((s) => !(s.ratio > 0));
  const badDay = (fallback: string): string => badSplit?.day ?? fallback;
  // 7. a move: at its own price, else at the close of its move day times the split factor
  const priceOf = new Map<TrRow, number>();
  for (const r of inside) {
    if (r.kind !== 'inkind') continue;
    if (r.t.price !== undefined && r.t.price > 0) { priceOf.set(r, r.t.price); continue; }
    const close = closeOn(symbol, r.pairDay ?? r.t.date);
    if (close === null || !Number.isFinite(close)) return none(closeOn.trusted?.(symbol) === false ? 'untrusted' : r.merger ? 'merger' : 'inkind', { from, clamped, day: r.t.date });
    const f = r.factor ?? 1;
    if (!(f > 0)) return none('corporate', { from, clamped, day: badDay(r.t.date) });
    priceOf.set(r, close * f);
  }
  // 8. the start value
  let start = 0;
  let held: TrCell['held'];
  if (!clamped) {
    // a few trading days: only the close of that very day, an older one would be a longer period
    const c = trDays(period) === null ? closeOn(symbol, B) : closeOn(symbol, B, 0);
    if (c === null || !Number.isFinite(c)) return none(closeOn.trusted?.(symbol) === false ? 'untrusted' : 'noClose', { from, clamped, day: B });
    const f = trSplitFactor(a.splits ?? [], B);
    if (!(f > 0)) return none('corporate', { from, clamped, day: badDay(B) });
    held = { shares: rows.filter((r) => r.t.date <= B).reduce((s, r) => s + r.dq, 0) * f, close: c };
    start = held.shares * c;
  }
  // 9 to 11. the dollars, the base, the percent
  const parts = { start, value, bought: 0, sold: 0, income: 0, reinvested: 0, moved: 0 };
  let dollars = 0;
  let base = start;
  let gross = start;
  const money: Flow[] = start ? [{ date: from, net: -start }] : [];
  inside.forEach((r) => {
    const w = r.t.date <= from ? 1 : dietzWeight(r.t.date, from, today);
    let usd = 0;
    let put = 0;
    if (r.kind === 'trade' || r.kind === 'mergerOut') { usd = r.t.net; put = -r.t.net; if (r.t.net < 0) parts.bought -= r.t.net; else if (r.t.net > 0) parts.sold += r.t.net; }
    else if (r.kind === 'reinvest') { usd = r.t.net; parts.reinvested -= r.t.net; }
    else if (r.kind === 'income') { usd = r.t.net; parts.income += r.t.net; }
    else if (r.kind === 'inkind') { const v = r.dq * priceOf.get(r)!; usd = -v; put = v; parts.moved -= v; }
    dollars += usd;
    if (usd) money.push({ date: r.t.date, net: usd });
    base += put * w;
    if (put * w > 0) gross += put * w;
  });
  const raw = value - start + dollars;
  const pct = base > 0 && base >= 0.1 * gross ? (raw / base) * 100 : null;
  const last = inside.filter((r) => !!r.merger).pop();
  const rates = a.rates ? { rates: ratesOf({ symbol, rows, inside, qty: a.qty ?? 0, value, from, today, startClose: held?.close, movedAt: priceOf, money, splits: a.splits ?? [], closeOn }) } : {};
  return { usd: cents(raw), pct, base, from, clamped, why: 'ok', parts, dividends: cents(inside.reduce((s, r) => s + (r.kind === 'income' && r.t.cat === 'DV' ? r.t.net : 0), 0)), ...(last && last.merger ? { merger: { day: last.t.date, ...last.merger } } : {}), ...(held ? { held } : {}), ...rates };
}

/**
 * XIRR and TWR of one ok cell. XIRR: the rate of the money itself (app/xirr.ts). TWR: how the ticker did while it was held,
 * whatever the size of each buy: a buy or a sale moves shares at their price and changes no return, so the chain between
 * them comes down to the price now over the price at the start, times (1 + dividend / value of the shares) for each day
 * with a payment. The start price is the close of the base day, or for a holding younger than the period what its first
 * day's shares cost. Every price is in today's shares (the splits taken out). A payment day is priced by the shares bought
 * or reinvested that day, else by its close; with neither there is no number, never a guess. A merger or an unknown
 * corporate action inside the period has no price of the earlier shares: no TWR
 */
function ratesOf(a: { symbol: string; rows: readonly TrRow[]; inside: readonly TrRow[]; qty: number; value: number; from: string; today: string; startClose: number | undefined; movedAt: ReadonlyMap<TrRow, number>; money: readonly Flow[]; splits: readonly TrSplit[]; closeOn: CloseOn }): TrRates {
  const { rows, inside, from, today, splits } = a;
  const money = a.money.concat({ date: today, net: a.value });
  const rates = { money, xirr: xirr(money), days: dayGap(from, today) };
  const no = (twrWhy: TwrWhy, twrDay: string): TrRates => ({ ...rates, twr: null, twrWhy, twrDay });
  const noPrice = (day: string): TrRates => no(a.closeOn.trusted?.(a.symbol) === false ? 'untrusted' : 'noClose', day);
  const merger = inside.find((r) => r.kind === 'mergerIn' || r.kind === 'mergerOut');
  if (merger) return no('merger', merger.t.date);
  const unknown = inside.find((r) => r.kind === 'corporate')?.t.date ?? splits.find((s) => s.day >= from && !(s.ratio > 0))?.day;
  if (unknown) return no('corporate', unknown);
  // what the shares that came in on a day cost each, in today's shares; null when none did
  const paid = (day: string): number | null => {
    let usd = 0;
    let shares = 0;
    inside.forEach((r) => {
      if (r.t.date !== day || !(r.dq > 0) || r.kind === 'split') return;
      usd += r.kind === 'inkind' ? (a.movedAt.get(r) ?? 0) * r.dq : -r.t.net;
      shares += r.dq;
    });
    return shares > 0 && usd > 0 ? usd / shares / trSplitFactor(splits, day) : null;
  };
  const start = a.startClose ?? paid(from);
  if (!start || !(a.qty > 0)) return noPrice(from);
  let growth = a.value / a.qty / start;
  const payments = new Map<string, number>();
  inside.forEach((r) => { if (r.kind === 'income') payments.set(r.t.date, (payments.get(r.t.date) ?? 0) + r.t.net); });
  // the shares at the end of a day, in today's shares
  const sharesOn = (day: string): number => rows.reduce((s, r) => (r.t.date <= day ? s + r.dq : s), 0) * trSplitFactor(splits, day);
  for (const [day, usd] of Array.from(payments)) {
    const price = paid(day) ?? a.closeOn(a.symbol, day);
    if (!price) return noPrice(day);
    // paid for the shares held before the day, else (a payment on the first day) for those of that day
    const before = sharesOn(addDays(day, -1));
    const shares = before > ZERO ? before : sharesOn(day);
    if (!(shares > ZERO)) return noPrice(day);
    growth *= Math.max(0, 1 + usd / (shares * price));
  }
  return { ...rates, twr: (growth - 1) * 100, twrWhy: 'ok' };
}

/** the XIRR of a total row: the money of every cell that has it put together, never an average of rates */
export const xirrTotal = (cells: ReadonlyArray<{ rates?: { money: Flow[] } } | undefined>): Xirr | null =>
  xirr(cells.reduce<Flow[]>((all, c) => { c?.rates?.money.forEach((f) => all.push(f)); return all; }, []));

/** a total row: usd = the sum of the cells that have one, pct = that sum over the sum of their bases (cells with a
 *  base), null when no cell has dollars or the bases sum to 0 or less */
export function trTotal(cells: ReadonlyArray<Pick<TrCell, 'usd' | 'base'> | undefined>): { usd: number | null; pct: number | null } {
  const withUsd = cells.filter((c): c is Pick<TrCell, 'usd' | 'base'> => !!c && c.usd !== null);
  if (!withUsd.length) return { usd: null, pct: null };
  const usd = withUsd.reduce((s, c) => s + Math.round(c.usd! * 100), 0) / 100;
  const bases = withUsd.filter((c) => c.base !== null).reduce((s, c) => s + c.base!, 0);
  return { usd, pct: bases > 0 ? (usd / bases) * 100 : null };
}

/**
 * The TR cells of the positions: every position of kind `position` gets `tr` with one cell per period of `periods`,
 * worked out over the ledger of its ticker in the accounts `scope` gives; the other kinds are returned as they are; an
 * empty `periods` returns `ps` itself. `rates`: the periods whose XIRR and TWR are worked out too (their columns are used)
 */
export function withTr(ps: Position[], index: Map<string, Txn[]>, scope: (p: Position) => ReadonlySet<string>, periods: readonly TrSpan[], today: string, closeOn: CloseOn, rates: readonly TrSpan[] = []): Position[] {
  if (!periods.length) return ps;
  return ps.map((p) => {
    if (p.kind !== 'position') return p;
    const symbol = trSymbol(p.symbol);
    const rows = trLedger(index.get(symbol), scope(p), today);
    const splits = trSplits(index.get(symbol), symbol, today);
    const tr: Partial<Record<string, TrCell>> = {};
    periods.forEach((period) => { tr[period] = totalReturn({ symbol, rows, qty: p.quantity, value: p.currentValue, period, today, closeOn, splits, rates: rates.indexOf(period) >= 0 }); });
    return { ...p, tr };
  });
}
