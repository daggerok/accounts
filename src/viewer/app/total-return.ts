/// <reference lib="esnext" />
// The TR columns of Positions (owner 2026-12-14: "we must implement my perf which should calc correctly including my
// buyings, I want to see facts, not theoretical future returns"; plan personal-perf-columns, sections 3 and 7.1): the
// owner's own total return per ticker and period from his transactions. A buy and a sale move money in and out of the
// ticker, a dividend is a result (also when it is reinvested, then the reinvestment is a buy), shares moved with no money
// count at the close of their move day. The current holding starts at the first buy of the shares held now; a period
// longer than the holding gives the number of All (the clamp). The percent is Modified Dietz over the money from
// outside the ticker. Pure: no date rule of a period lives here, trBaseDay asks shared/history.ts periodBefore
import type { Txn } from '../../shared/transactions';
import type { Position } from '../../shared/model';
import { addDays } from '../../shared/dates';
import { ALL_PERIODS, dayGap, dietzWeight, periodBefore } from '../../shared/history';
import { isFlow, isShareTransfer } from './pnl';

const TR_SET = ['WTD', '1W', 'MTD', '1M', 'QTD', '1Q', '6MTD', '6M', '9MTD', '3Q', 'YTD', '1Y', '2Y', '3Y', '5Y', '10Y', 'All'] as const;
export type TrPeriod = (typeof TR_SET)[number];
/** the periods of the TR columns: Summary's own list and order (shared/history.ts ALL_PERIODS), 17 of them */
export const TR_PERIODS: readonly TrPeriod[] = ALL_PERIODS.filter((p): p is TrPeriod => (TR_SET as readonly string[]).indexOf(p) >= 0);
/** the base day of a period: the day before Summary's start day (periodBefore); '' for All */
export const trBaseDay = (period: TrPeriod, today: string): string => (period === 'All' ? '' : addDays(periodBefore(period, today), -1));
export type TrRowKind = 'trade' | 'reinvest' | 'income' | 'inkind' | 'corporate' | 'none';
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

/** section 3.1, the first line of its table that fits: cancelled or isFlow -> 'none', trIsMove -> 'inkind', then
 *  trade, reinvest, income, corporate, else 'none' */
export function trRowKind(t: Txn): TrRowKind {
  if (t.cancelled || isFlow(t)) return 'none';
  if (trIsMove(t)) return 'inkind';
  if (t.qty !== 0 && t.net !== 0) return t.cat === 'DV' ? 'reinvest' : 'trade';
  if (t.qty === 0 && t.net !== 0) return 'income';
  if (t.qty !== 0 && t.net === 0) return 'corporate';
  return 'none';
}

/** the change of the shares: -|qty| for a ZZ SL TFR row, else qty */
export const trDq = (t: Txn): number => (t.cat === 'ZZ' && t.sub === 'SL' && t.mnemonic === 'TFR' ? -Math.abs(t.qty) : t.qty);

/** a symbol as the ledger keys it: trimmed, trailing * dropped */
export const trSymbol = (s: string): string => s.trim().replace(/\*+$/, '');
/** the ledger key of a row: its symbol, and with no symbol '#' + its cusip; '' when it has neither */
export const trKey = (t: Pick<Txn, 'symbol' | 'cusip'>): string => trSymbol(t.symbol) || (t.cusip ? `#${t.cusip.trim()}` : '');

/** trKey -> its rows that are not 'none', oldest first (the order of the store kept inside a day); a row whose key
 *  is '' is in no ledger */
export function trIndex(rows: readonly Txn[]): Map<string, Txn[]> {
  const out = new Map<string, Txn[]>();
  rows.forEach((t) => {
    const key = trKey(t);
    if (!key || trRowKind(t) === 'none') return;
    const list = out.get(key);
    if (list) list.push(t); else out.set(key, [t]);
  });
  out.forEach((list, key) => { out.set(key, oldestFirst(list, (t) => t.date)); });
  return out;
}
// by day, the order of the store kept inside a day
function oldestFirst<T>(list: readonly T[], day: (x: T) => string): T[] {
  return list.map((x, i) => ({ x, i })).sort((a, b) => (day(a.x) < day(b.x) ? -1 : day(a.x) > day(b.x) ? 1 : a.i - b.i)).map((y) => y.x);
}

/** the close of the last trading day on or before `day`, at most 7 days back; null when unknown */
export type CloseOn = (symbol: string, day: string) => number | null;

/** the rows of a ticker in a scope: those of `accounts`, dated on or before `today`; `all` holds the ticker's rows of
 *  EVERY account, the pairs of inkind rows (section 3.1) are found over all of them; a pair with both sides in the
 *  scope is dropped; an inkind row whose partner is outside it gets `pairDay`, the earlier day of the pair; an inkind
 *  row with no pair has no `pairDay` */
export interface TrRow { t: Txn; kind: Exclude<TrRowKind, 'none'>; dq: number; pairDay?: string }
export function trLedger(all: readonly Txn[] | undefined, accounts: ReadonlySet<string>, today: string): TrRow[] {
  // 1. every row of the ticker that counts, in the order of `all`
  const rows: TrRow[] = [];
  (all ?? []).forEach((t) => {
    if (t.date > today) return;
    const kind = trRowKind(t);
    if (kind === 'none') return;
    rows.push({ t, kind, dq: kind === 'income' ? 0 : trDq(t) });
  });
  // 2. rule P-A over the inkind rows of every account: each row not yet paired takes the first later row that is not
  // paired, is in another account, moves the same shares the other way and is at most TR_PAIR_DAYS days later
  const moves = oldestFirst(rows.filter((r) => r.kind === 'inkind'), (r) => r.t.date);
  const mate = new Map<TrRow, TrRow>();
  moves.forEach((a, i) => {
    if (mate.has(a)) return;
    for (let j = i + 1; j < moves.length; j++) {
      const b = moves[j]!;
      if (dayGap(a.t.date, b.t.date) > TR_PAIR_DAYS) break;
      if (mate.has(b) || b.t.account === a.t.account || Math.abs(a.dq + b.dq) >= ZERO) continue;
      mate.set(a, b);
      mate.set(b, a);
      break;
    }
  });
  // 3. no groups: rule P-B is not built (plan section 6.3, D2). 4. the rows of the scope, a pair inside it dropped
  return rows.filter((r) => accounts.has(r.t.account)).reduce<TrRow[]>((out, r) => {
    const other = mate.get(r);
    if (!other) out.push(r);
    else if (!accounts.has(other.t.account)) out.push({ ...r, pairDay: r.t.date < other.t.date ? r.t.date : other.t.date });
    return out;
  }, []);
}

export type TrWhy = 'ok' | 'noRows' | 'qty' | 'uncovered' | 'corporate' | 'inkind' | 'noClose' | 'noValue';
export interface TrCell {
  usd: number | null;      // rounded to cents
  pct: number | null;      // percent units, not rounded
  base: number | null;     // the base of the percent in dollars, not rounded
  from: string | null;     // H when clamped, else B
  clamped: boolean;
  why: TrWhy;
  day?: string;            // the day the tooltip names for corporate, inkind, noClose
  parts?: { start: number; value: number; bought: number; sold: number; income: number; reinvested: number; moved: number };
}

const cents = (x: number): number => Math.round(x * 100) / 100;
const none = (why: TrWhy, more: { from?: string | null; clamped?: boolean; day?: string } = {}): TrCell =>
  ({ usd: null, pct: null, base: null, from: more.from ?? null, clamped: more.clamped ?? false, why, ...(more.day ? { day: more.day } : {}) });

export function totalReturn(a: { symbol: string; rows: readonly TrRow[]; qty: number | undefined; value: number | undefined; period: TrPeriod; today: string; closeOn: CloseOn }): TrCell {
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
  const B = trBaseDay(period, today);
  const clamped = period === 'All' || B < H;
  const from = clamped ? H : B;
  // 5. the rows of the period
  const inside = rows.filter((r) => (clamped ? r.t.date >= H : r.t.date > B));
  // 6. a corporate row: no number until its kind is known, unless it only adds shares later in a clamped holding
  const first = rows.find((r) => r.dq !== 0 && r.t.date >= H);
  const corporate = inside.find((r) => r.kind === 'corporate' && !(clamped && r.dq > 0 && r !== first));
  if (corporate) return none('corporate', { from, clamped, day: corporate.t.date });
  // 7. a move: at its own price, else at the close of its move day
  const priceOf = new Map<TrRow, number>();
  for (const r of inside) {
    if (r.kind !== 'inkind') continue;
    const price = r.t.price !== undefined && r.t.price > 0 ? r.t.price : closeOn(symbol, r.pairDay ?? r.t.date);
    if (price === null || !Number.isFinite(price)) return none('inkind', { from, clamped, day: r.t.date });
    priceOf.set(r, price);
  }
  // 8. the start value
  let start = 0;
  if (!clamped) {
    const c = closeOn(symbol, B);
    if (c === null || !Number.isFinite(c)) return none('noClose', { from, clamped, day: B });
    start = rows.filter((r) => r.t.date <= B).reduce((s, r) => s + r.dq, 0) * c;
  }
  // 9 to 11. the dollars, the base, the percent
  const parts = { start, value, bought: 0, sold: 0, income: 0, reinvested: 0, moved: 0 };
  let dollars = 0;
  let base = start;
  let gross = start;
  inside.forEach((r) => {
    const w = r.t.date <= from ? 1 : dietzWeight(r.t.date, from, today);
    let usd = 0;
    let put = 0;
    if (r.kind === 'trade') { usd = r.t.net; put = -r.t.net; if (r.t.net < 0) parts.bought -= r.t.net; else parts.sold += r.t.net; }
    else if (r.kind === 'reinvest') { usd = r.t.net; parts.reinvested -= r.t.net; }
    else if (r.kind === 'income') { usd = r.t.net; parts.income += r.t.net; }
    else if (r.kind === 'inkind') { const v = r.dq * priceOf.get(r)!; usd = -v; put = v; parts.moved -= v; }
    dollars += usd;
    base += put * w;
    if (put * w > 0) gross += put * w;
  });
  const raw = value - start + dollars;
  const pct = base > 0 && base >= 0.1 * gross ? (raw / base) * 100 : null;
  return { usd: cents(raw), pct, base, from, clamped, why: 'ok', parts };
}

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
 * empty `periods` returns `ps` itself
 */
export function withTr(ps: Position[], index: Map<string, Txn[]>, scope: (p: Position) => ReadonlySet<string>, periods: readonly TrPeriod[], today: string, closeOn: CloseOn): Position[] {
  if (!periods.length) return ps;
  return ps.map((p) => {
    if (p.kind !== 'position') return p;
    const symbol = trSymbol(p.symbol);
    const rows = trLedger(index.get(symbol), scope(p), today);
    const tr: Partial<Record<string, TrCell>> = {};
    periods.forEach((period) => { tr[period] = totalReturn({ symbol, rows, qty: p.quantity, value: p.currentValue, period, today, closeOn }); });
    return { ...p, tr };
  });
}
