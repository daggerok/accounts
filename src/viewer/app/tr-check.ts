/// <reference lib="esnext" />
// The TR check of Fidelity Summary (plan personal-perf-columns, sections 5.2, 6.1 and 10): the dollars of every ticker
// of an account, held or closed, plus the account's cash results, must add up to the account's own result by Fidelity's
// balances and deposits (Summary's own periodGain). An account that does not add up marks its TR cells with ≈, never a
// silently wrong number. The bridge from Total G/L to Total return (R0 of section 6.1) is drawn beside it. Pure, made of
// the rules of app/total-return.ts: a row is of the kind trRowKind says, a share move is priced at the close of its move
// day (pairDay, split factor), a row with no symbol is in the book '#' + its cusip
import type { Account, Dataset, Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { coversPeriod, periodGain, type History, type Point } from '../../shared/history';
import { perfChange, perfOf, type Performance, type PerfPeriod } from '../../shared/performance';
import { isFlow } from './invested';
import type { Flow } from './pnl';
import { trDq, trKey, trLedger, trRowKind, trSplitFactor, trSplits, trSymbol, type CloseOn } from './total-return';

export type TrCheckSpan = 'All' | 'YTD' | '1Y' | '1Q' | '1M';
/** the spans of the check, in the order of its table */
export const TR_CHECK_SPANS: readonly TrCheckSpan[] = ['All', 'YTD', '1Y', '1Q', '1M'];
/** why a ticker has no number for a base day: its rows miss the shares held, no close for the start or a move, the
 *  closes disagree with its buy prices, no current value */
export type TrMissingWhy = 'qty' | 'noClose' | 'inkind' | 'untrusted' | 'noValue';
export interface TrCheckRow {
  account: string;
  span: TrCheckSpan;
  ours: number | null;      // the tickers' dollars plus the cash results; null unless the row is complete
  reference: number | null; // Fidelity's balances and deposits: periodGain(series, trFlows, span).change
  diff: number | null;      // ours - reference
  flowsDiff: number | null; // All: the account's share moves at our closes - Fidelity's own value of them
  movesOff: boolean;        // All: the share moves differ beyond the allowance, so the row is off even when the dollars add up
  state: 'ok' | 'off' | 'incomplete' | 'skipped';
  held: number;             // the dollars of the tickers with a position
  closed: number;           // the dollars of the tickers without one
  cash: number;             // the cash results: interest, fees, rows with no ticker that are not money moved
  missing: string[];        // the tickers with no number for this base day
  unknown: number;          // the rows with no symbol and no cusip that change shares
  from: string;             // the base day ('' for All)
  closedList: Array<{ symbol: string; usd: number }>; // the closed holdings with their dollars, biggest first
  missingWhy: Record<string, TrMissingWhy>;
  fidelity: number | null;  // Fidelity's own gain of the period of the same name, for the eye only (its days are not kept)
}

// a share count this close to zero is zero; the rows may miss the shares held by this much (as app/total-return.ts)
const ZERO = 0.00005;
const QTY_SLACK = 0.002;
const cents = (x: number): number => Math.round(x * 100) / 100 + 0; // + 0: never -0
// Fidelity's period of the same name, for the eye
const FIDELITY_SPAN: Record<TrCheckSpan, PerfPeriod> = { All: 'LIFE', YTD: 'YTD', '1Y': '1Y', '1Q': '3M', '1M': '1M' };

/** a share move of the account with its value at the close of its move day (dq x close x split factor, or its own price
 *  when it has one); null when there is no such close */
interface Move { t: Txn; key: string; value: number | null; why?: TrMissingWhy }
// the rows of every account by their ledger key (trKey), the order of the store
function byKey(rows: readonly Txn[]): Map<string, Txn[]> {
  const out = new Map<string, Txn[]>();
  rows.forEach((t) => { const k = trKey(t); if (!k) return; const l = out.get(k); if (l) l.push(t); else out.set(k, [t]); });
  return out;
}
// the share moves of `account` (section 3.1): paired over the rows of every account (rule P-A), a move whose pair is in
// another account priced at the close of the earlier day of the pair, else at its own day's close
function movesOf(rows: readonly Txn[], keyed: Map<string, Txn[]>, account: string, closeOn: CloseOn, today: string): Move[] {
  const keys: string[] = [];
  rows.forEach((t) => { if (t.account === account && t.date <= today && trRowKind(t) === 'inkind') { const k = trKey(t); if (k && keys.indexOf(k) < 0) keys.push(k); } });
  const out: Move[] = [];
  keys.forEach((key) => {
    const all = keyed.get(key) ?? [];
    const splits = trSplits(all, key, today);
    trLedger(all.filter((t) => trRowKind(t) === 'inkind'), new Set([account]), today).forEach((r) => {
      const t = r.t;
      if (t.price !== undefined && t.price > 0) { out.push({ t, key, value: r.dq * t.price }); return; }
      const close = closeOn(key, r.pairDay ?? t.date);
      const f = trSplitFactor(splits, r.pairDay ?? t.date);
      if (close === null || !Number.isFinite(close) || !(f > 0)) out.push({ t, key, value: null, why: closeOn.trusted?.(key) === false ? 'untrusted' : 'inkind' });
      else out.push({ t, key, value: r.dq * close * f });
    });
  });
  return out;
}

/**
 * The money that came into or left one account, for periodGain (section 10): each money move (isFlow) with its net and
 * each share move at the close of its move day (dq x close: shares in are money put in), whatever its day; no opening
 * line (the first daily value is not used for All). A move with no close is left out: the check calls it missing
 */
export function trFlows(rows: readonly Txn[], account: string, closeOn: CloseOn, today = '9999-12-31'): Flow[] {
  return flowsOf(rows, account, movesOf(rows, byKey(rows), account, closeOn, today), today);
}
function flowsOf(rows: readonly Txn[], account: string, moves: readonly Move[], today: string): Flow[] {
  const out: Flow[] = rows.filter((t) => t.account === account && t.date <= today && isFlow(t)).map((t) => ({ date: t.date, net: t.net }));
  moves.forEach((m) => { if (m.value !== null) out.push({ date: m.t.date, net: m.value }); });
  return out;
}

// a book of the account: its own rows (not chained), its position (a '#' book takes the position with its cusip whose
// own symbol has no book in the index)
interface Book { key: string; rows: Txn[]; pos?: Position }
function booksOf(a: { account: Account; positions: readonly Position[]; index: Map<string, Txn[]>; rows: readonly Txn[]; core: ReadonlySet<string> }, today: string): Book[] {
  const n = a.account.number;
  const books = new Map<string, Book>();
  a.rows.forEach((t) => {
    if (t.account !== n || t.date > today || trRowKind(t) === 'none') return;
    const key = trKey(t);
    if (!key || a.core.has(key)) return;
    const b = books.get(key);
    if (b) b.rows.push(t); else books.set(key, { key, rows: [t] });
  });
  a.positions.forEach((p) => {
    if (p.account !== n || p.kind !== 'position') return;
    const sym = trSymbol(p.symbol);
    const hash = p.cusip ? `#${p.cusip.trim()}` : '';
    const key = !a.index.has(sym) && hash && books.has(hash) && !books.get(hash)!.pos ? hash : sym;
    if (!key || a.core.has(key)) return;
    const b = books.get(key);
    if (!b) books.set(key, { key, rows: [], pos: p });
    else if (!b.pos) b.pos = p;
  });
  books.forEach((b) => { b.rows = b.rows.map((t, i) => ({ t, i })).sort((x, y) => (x.t.date < y.t.date ? -1 : x.t.date > y.t.date ? 1 : x.i - y.i)).map((x) => x.t); });
  return Array.from(books.values());
}
// the cash results of the account after `from`: rows with no ticker (no symbol, no cusip) or of the core symbol, quantity
// 0, net not 0, not money moved, not cancelled
function cashOf(rows: readonly Txn[], account: string, core: ReadonlySet<string>, from: string, today: string): number {
  return rows.reduce((s, t) => {
    if (t.account !== account || t.date <= from || t.date > today || t.cancelled || isFlow(t) || t.qty !== 0 || t.net === 0) return s;
    const key = trKey(t);
    return !key || core.has(key) ? s + t.net : s;
  }, 0);
}
// the rows of the account with no symbol and no cusip that change shares, after `from`
const unknownOf = (rows: readonly Txn[], account: string, from: string, today: string): number =>
  rows.filter((t) => t.account === account && t.date > from && t.date <= today && !t.cancelled && !isFlow(t) && t.qty !== 0 && !trKey(t)).length;

/**
 * One account and span of the check (section 5.2): series = the account's daily values before `today` plus its balance
 * today; skipped when the series has fewer than 2 points or does not cover a year span; reference = periodGain's change
 * with trFlows; ours = each ticker's value now - its shares at the end of the base day x that day's close + the dollars
 * of its rows after it, plus the cash results after it. ok when |ours - reference| <= max($1, 0.01% of the balance)
 * and, for All, |flows difference| <= max($1, 0.01% of the balance, 2% of the account's moves); a ticker with no number
 * or a row of no known kind makes it incomplete; else off
 */
export function trCheck(a: { account: Account; positions: readonly Position[]; index: Map<string, Txn[]>; rows: readonly Txn[]; history: History | undefined; perf: Performance | undefined; core: ReadonlySet<string>; span: TrCheckSpan; today: string; closeOn: CloseOn }): TrCheckRow {
  const { account, span, today, closeOn } = a;
  const n = account.number;
  const fid = perfChange(perfOf(a.perf, [n], FIDELITY_SPAN[span]));
  const row: TrCheckRow = { account: n, span, ours: null, reference: null, diff: null, flowsDiff: null, movesOff: false, state: 'skipped', held: 0, closed: 0, cash: 0, missing: [], unknown: 0, from: '', closedList: [], missingWhy: {}, fidelity: fid ? fid.change : null };
  const balance = account.balance;
  if (typeof balance !== 'number' || !Number.isFinite(balance)) return row;
  const series: Point[] = (a.history?.[n] ?? []).filter((p) => p.date < today).concat([{ date: today, value: balance }]);
  if (series.length < 2 || !coversPeriod(series[0]!.date, today, span)) return row;
  const keyed = byKey(a.rows);
  const moves = movesOf(a.rows, keyed, n, closeOn, today);
  const ref = periodGain(series, flowsOf(a.rows, n, moves, today), span);
  if (!ref) return row;
  const B = span === 'All' ? '' : ref.from.date;
  row.from = B;
  row.reference = ref.change;
  const moveOf = new Map(moves.map((m) => [m.t, m] as [Txn, Move]));
  const miss = (key: string, why: TrMissingWhy) => { if (!row.missingWhy[key]) { row.missing.push(key); row.missingWhy[key] = why; } };
  let held = 0;
  let closed = 0;
  booksOf(a, today).forEach((b) => {
    const shares = b.rows.reduce((s, t) => s + (trRowKind(t) === 'income' ? 0 : trDq(t)), 0);
    if (!(Math.abs((b.pos?.quantity ?? 0) - shares) <= QTY_SLACK)) { miss(b.key, 'qty'); return; }
    const value = b.pos ? b.pos.currentValue : 0;
    if (typeof value !== 'number' || !Number.isFinite(value)) { miss(b.key, 'noValue'); return; }
    // the start: the shares at the end of the base day at its close
    let start = 0;
    const atB = B ? b.rows.filter((t) => t.date <= B).reduce((s, t) => s + (trRowKind(t) === 'income' ? 0 : trDq(t)), 0) : 0;
    if (Math.abs(atB) >= ZERO) {
      const c = closeOn(b.key, B);
      const f = trSplitFactor(trSplits(keyed.get(b.key), b.key, today), B);
      if (c === null || !Number.isFinite(c) || !(f > 0)) { miss(b.key, closeOn.trusted?.(b.key) === false ? 'untrusted' : 'noClose'); return; }
      start = atB * f * c;
    }
    // the dollars of its rows after the base day
    let dollars = 0;
    for (const t of b.rows) {
      if (t.date <= B) continue;
      const kind = trRowKind(t);
      if (kind === 'trade' || kind === 'mergerOut' || kind === 'reinvest' || kind === 'income') dollars += t.net;
      else if (kind === 'inkind') {
        const m = moveOf.get(t);
        if (!m || m.value === null) { miss(b.key, m?.why ?? 'inkind'); return; }
        dollars -= m.value;
      }
    }
    const usd = value - start + dollars;
    if (b.pos) held += usd;
    else { closed += usd; if (Math.abs(usd) >= 0.005) row.closedList.push({ symbol: b.key, usd: cents(usd) }); }
  });
  row.held = cents(held);
  row.closed = cents(closed);
  row.cash = cents(cashOf(a.rows, n, a.core, B, today));
  row.unknown = unknownOf(a.rows, n, B, today);
  row.closedList.sort((x, y) => Math.abs(y.usd) - Math.abs(x.usd));
  // All: our value of the account's share moves against Fidelity's own (LIFE begin + deposits - withdrawals - money moved)
  const life = perfOf(a.perf, [n], 'LIFE');
  const movedOurs = moves.some((m) => m.value === null) ? null : -moves.reduce((s, m) => s + m.value!, 0);
  if (span === 'All' && life && movedOurs !== null) row.flowsDiff = cents(movedOurs - movedFidelityOf(a.rows, n, life, today));
  if (row.missing.length || row.unknown > 0) { row.state = 'incomplete'; return row; }
  row.ours = cents(row.held + row.closed + row.cash);
  row.diff = cents(row.ours - row.reference);
  const tol = Math.max(1, 0.0001 * Math.abs(balance));
  const movesTol = Math.max(tol, 0.02 * moves.reduce((s, m) => s + Math.abs(m.value ?? 0), 0));
  row.movesOff = span === 'All' && row.flowsDiff !== null && Math.abs(row.flowsDiff) > movesTol;
  row.state = Math.abs(row.diff) <= tol && !row.movesOff ? 'ok' : 'off';
  return row;
}
// Fidelity's own value of the account's share moves: the money moved (isFlow) less what it counted as put in
const movedFidelityOf = (rows: readonly Txn[], account: string, life: { begin: number; deposits: number; withdrawals: number }, today: string): number =>
  rows.filter((t) => t.account === account && t.date <= today && isFlow(t)).reduce((s, t) => s + t.net, 0) - (life.begin + life.deposits - life.withdrawals);

/** the number a cell of the card shows: the dollars difference, but when the dollars add up and only the share moves are
 *  off, the moves' difference, so an off cell is never a red zero; `moves` says the number is the moves' one */
export function trShown(r: Pick<TrCheckRow, 'diff' | 'flowsDiff' | 'movesOff'>): { v: number | null; moves: boolean } {
  if (r.movesOff && r.diff !== null && Math.abs(r.diff) < 0.005) return { v: r.flowsDiff, moves: true };
  return { v: r.diff, moves: false };
}
/** the accounts whose All row is 'off' */
export function trOffAccounts(rows: readonly TrCheckRow[]): Set<string> {
  return new Set(rows.filter((r) => r.span === 'All' && r.state === 'off').map((r) => r.account));
}

/**
 * The accounts whose transactions do not add up to Fidelity's own result in the check for All, with the dollars they are off
 * by: the TR numbers of their positions start with ≈ (Positions) or are named so (Growth analytics)
 */
export function trOffOf(ds: Pick<Dataset, 'positions' | 'history' | 'performance'>, accounts: readonly Account[], rows: readonly Txn[], index: Map<string, Txn[]>, closeOn: CloseOn, today: string): Map<string, number> {
  const off = new Map<string, number>();
  const core = new Set(ds.positions.filter((p) => p.kind === 'core').map((p) => trSymbol(p.symbol)));
  accounts.forEach((account) => {
    const r = trCheck({ account, positions: ds.positions, index, rows, history: ds.history, perf: ds.performance, core, span: 'All', today, closeOn });
    if (r.state === 'off' && r.diff !== null) off.set(account.number, r.diff);
  });
  return off;
}

/**
 * The TR cells of an account that does not add up get its difference (Position.trOff, the cell shows ≈): a position of
 * one account takes its account's; a merged line (MergedPosition.accounts) the biggest of its accounts' by size
 */
export function withTrOff<P extends Position>(ps: P[], off: ReadonlyMap<string, number>): P[] {
  if (!off.size) return ps;
  return ps.map((p) => {
    if (p.kind !== 'position') return p;
    const accounts = (p as P & { accounts?: string[] }).accounts ?? [p.account];
    const diffs = accounts.map((n) => off.get(n)).filter((d): d is number => d !== undefined);
    if (!diffs.length) return p;
    return { ...p, trOff: diffs.reduce((m, d) => (Math.abs(d) > Math.abs(m) ? d : m), diffs[0]!) };
  });
}

export interface BasisCheck { matched: number; matchedBuysOnly: number; other: Array<{ symbol: string; diff: number }> }
/**
 * Section 5.1 over the account rows of the table: buy-only holdings whose All cell is ok (no sale, no move, no merger).
 * matched: |cost basis - buys - reinvestments| <= 0.05; else matchedBuysOnly: |cost basis - buys| <= 0.05; else other
 * with diff = cost basis - buys - reinvestments
 */
export function basisCheck(ps: readonly Position[]): BasisCheck {
  const out: BasisCheck = { matched: 0, matchedBuysOnly: 0, other: [] };
  ps.forEach((p) => {
    const c = p.tr?.All;
    const x = c?.parts;
    if (p.kind !== 'position' || !c || c.why !== 'ok' || !x || c.merger || typeof p.costBasisTotal !== 'number') return;
    if ((x.sold ?? 0) !== 0 || (x.moved ?? 0) !== 0) return;
    const bought = x.bought ?? 0;
    const reinvested = x.reinvested ?? 0;
    if (Math.abs(p.costBasisTotal - bought - reinvested) <= 0.05) out.matched += 1;
    else if (Math.abs(p.costBasisTotal - bought) <= 0.05) out.matchedBuysOnly += 1;
    else out.other.push({ symbol: p.symbol, diff: cents(p.costBasisTotal - bought - reinvested) });
  });
  return out;
}

export interface TrBridge { totalReturn: number | null; totalGl: number; realizedClosed: number; realizedHeld: number; income: number; cash: number; moved: number | null; movedFidelity: number | null; setAside: string[]; unexplained: number | null }
/**
 * The bridge of section 6.1 as corrected after R0: Total return (Fidelity's gain over the life of the account) = Total
 * G/L (its positions) + realized on closed tickers (-paid) + realized on held ones (cost basis - paid) + dividends and
 * other payments + cash interest and fees + shares moved with no money (at our closes, else Fidelity's own value) + not
 * explained. paid = -(the net of the ticker's trades and reinvestments)
 */
export function trBridge(a: { account: Account; positions: readonly Position[]; index: Map<string, Txn[]>; rows: readonly Txn[]; perf: Performance | undefined; core: ReadonlySet<string>; closeOn: CloseOn; today?: string }): TrBridge {
  const today = a.today ?? '9999-12-31';
  const n = a.account.number;
  const life = perfOf(a.perf, [n], 'LIFE');
  let totalGl = 0;
  let realizedClosed = 0;
  let realizedHeld = 0;
  let income = 0;
  booksOf(a, today).forEach((b) => {
    let paid = 0;
    b.rows.forEach((t) => {
      const kind = trRowKind(t);
      if (kind === 'trade' || kind === 'mergerOut' || kind === 'reinvest') paid -= t.net;
      else if (kind === 'income') income += t.net;
    });
    if (!b.pos) { realizedClosed -= paid; return; }
    const gl = typeof b.pos.totalGl === 'number' ? b.pos.totalGl : 0;
    totalGl += gl;
    realizedHeld += (typeof b.pos.costBasisTotal === 'number' ? b.pos.costBasisTotal : (b.pos.currentValue ?? 0) - gl) - paid;
  });
  const moves = movesOf(a.rows, byKey(a.rows), n, a.closeOn, today);
  const setAside: string[] = [];
  moves.forEach((m) => { if (m.value === null && setAside.indexOf(m.key) < 0) setAside.push(m.key); });
  const moved = setAside.length ? null : cents(-moves.reduce((s, m) => s + m.value!, 0));
  const movedFidelity = life ? cents(movedFidelityOf(a.rows, n, life, today)) : null;
  const cash = cents(cashOf(a.rows, n, a.core, '', today));
  const totalReturn = life ? cents(life.gain) : null;
  const shares = moved ?? movedFidelity;
  const unexplained = totalReturn === null || shares === null ? null
    : cents(totalReturn - totalGl - realizedClosed - realizedHeld - income - cash - shares);
  return { totalReturn, totalGl: cents(totalGl), realizedClosed: cents(realizedClosed), realizedHeld: cents(realizedHeld), income: cents(income), cash, moved, movedFidelity, setAside, unexplained };
}

// Whether Summary draws the TR check card (owner 2026-12-15: a sanity check for the developer, not for every day): only
// with the setting on (prefs.trCheck, off by default), and not in the "rest" views; when it is false the card is not
// rendered, so its calculation does not run either
export const showTrCheck = (on: boolean, rest?: boolean): boolean => on && !rest;
