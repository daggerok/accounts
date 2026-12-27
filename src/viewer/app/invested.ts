/// <reference lib="esnext" />
// Invested (owner 2026-12-11): the money put into an account minus what was taken out
// Only money or shares that cross the border of an account change it: the opening, a bank transfer, an IRA contribution,
// cash and shares from or to another account. Dividends, interest, buys, sales and fees never do. A row that looks like
// such a move but is of no kind known here is not guessed: it is not counted and it is shown (isSuspect). Pure
import type { History } from '../../shared/history';
import type { Account } from '../../shared/model';
import { perfOf, type Performance } from '../../shared/performance';
import type { Txn } from '../../shared/transactions';
import { sumUsd } from './series';
import { trDq, trPairDay, trPairs, trSplitFactor, trSplits, trSymbol, type TrSplit } from './total-return';

export type MoveKind = 'opening' | 'bank' | 'ira' | 'cash' | 'shares';
export interface Move {
  id: string; // `${account}|opening`, `${account}|${index of the row in rows}`, `${account}|${day}|shares`
  account: string;
  date: string; // ISO day
  kind: MoveKind;
  amount: number; // dollars, minus = out
  exact: boolean; // false: share moves counted by the estimate
  symbol?: string; // shares: the ticker, or the unpriced tickers of an estimate joined by ', '
  qty?: number; // a priced share move: the shares, minus = out
  price?: number; // and what one of them counts for: the close of the transfer day in the shares of that day
  desc: string; // Fidelity's own words of the row ('' for the opening and for an estimate of shares)
}

/** the close of a ticker on a day or shortly before it (app/total-return.ts trCloseOn); null when there is none */
export type CloseOf = (symbol: string, day: string) => number | null;

/**
 * Money in or out, not a result: an electronic funds transfer (X2/DP), a transfer of cash between accounts (X1/OC TFR),
 * an IRA contribution for this year or the last (IA/OC CYC, PYC; seen on the owner's IRAs 2026-11-30, missed at first:
 * "these numbers are logically incorrect")
 */
export const isFlow = (t: Pick<Txn, 'cat' | 'sub' | 'mnemonic' | 'cancelled'>): boolean =>
  !t.cancelled && ((t.cat === 'X2' && t.sub === 'DP') || (t.cat === 'X1' && t.sub === 'OC' && t.mnemonic === 'TFR')
    || (t.cat === 'IA' && t.sub === 'OC' && (t.mnemonic === 'CYC' || t.mnemonic === 'PYC')));

/**
 * Shares moved in or out with no cash (ZZ/BY or ZZ/SL TFR, "TRANSFERRED FROM ..." from another broker): the row carries
 * no dollars. They are worth their close of the transfer day (sharePrices); without one, the day's balance change less
 * what else is known of that day (the market's move of that one day stays in it)
 */
export const isShareTransfer = (t: Pick<Txn, 'cat' | 'sub' | 'mnemonic' | 'cancelled' | 'net' | 'qty'>): boolean =>
  !t.cancelled && t.cat === 'ZZ' && (t.sub === 'BY' || t.sub === 'SL') && t.mnemonic === 'TFR' && t.net === 0 && t.qty !== 0;

/** the kind of a row, null when it is no move of money or shares over the border of its account */
export function moveKind(t: Txn): Exclude<MoveKind, 'opening'> | null {
  if (isShareTransfer(t)) return 'shares';
  if (!isFlow(t)) return null;
  return t.cat === 'X2' ? 'bank' : t.cat === 'IA' ? 'ira' : 'cash';
}

// dividends, reinvestments, foreign tax, fees, interest, buys and sells
const RESULT_CODES = ['DIV', 'RIN', 'FRN', 'FEE', 'INT', 'BOT', 'SLD'];
const MOVE_WORDS = /\b(?:(?:TRANSFER(?:RED)?|JOURNAL(?:ED)?|CONTRIB(?:UTION)?|ELECTRONIC FUNDS|WIRE|DEPOSIT|WITHDRAWAL|DISTRIBUTION|ROLLOVER|CONVERSION|CHECK|DEBIT|BILL PAY)\b|RECHARACTER|ACAT)/i;
// a merger and a stock split (total-return.ts knows both): shares change inside the account, nothing crosses its border
const isCorporate = (t: Txn): boolean => t.cat === 'IA' && ((t.sub === 'MR' && t.mnemonic === 'MER') || (t.sub === 'DS' && t.mnemonic === 'DST' && t.net === 0));

/** a row that looks like a move by its code or its words but is of no known kind: not counted, shown to the owner */
export function isSuspect(t: Txn): boolean {
  if (t.cancelled || moveKind(t) !== null || (t.net === 0 && t.qty === 0)) return false;
  if (t.cat === 'DV' || RESULT_CODES.indexOf(t.mnemonic) >= 0 || isCorporate(t)) return false;
  return t.mnemonic === 'TFR' || t.mnemonic === 'JNL' || t.cat === 'X1' || t.cat === 'X2' || MOVE_WORDS.test(t.desc);
}

export interface SharePrice { qty: number; price: number; amount: number }
/**
 * What a share transfer is worth: its shares (minus = out) times the close of the transfer day. The stored closes are
 * split-adjusted and the row's shares are not, so a later split of the ticker is undone by its ratio (app/total-return.ts
 * trSplits). The two sides of a transfer between two accounts (app/total-return.ts trPairs, over `rows` of every
 * account, shown or not) both take the earlier day, so they net to $0. Null without a close, or when the ratio of a later
 * split cannot be worked out: the estimate counts the row
 */
export function sharePrices(rows: readonly Txn[], closeOf: CloseOf | undefined): (t: Txn) => SharePrice | null {
  const splits = new Map<string, TrSplit[]>();
  const pairDay = new Map<Txn, string>();
  trPairs(rows.filter(isShareTransfer).map((t) => ({ t, dq: trDq(t) }))).forEach((b, a) => pairDay.set(a.t, trPairDay(a, b)));
  return (t) => {
    const symbol = trSymbol(t.symbol);
    const day = pairDay.get(t) ?? t.date;
    const close = closeOf && symbol && isShareTransfer(t) ? closeOf(symbol, day) : null;
    if (close === null) return null;
    // a split row that takes shares away (a reverse split) has no proven ratio
    if (rows.some((r) => !r.cancelled && r.date > day && r.cat === 'IA' && r.sub === 'DS' && r.mnemonic === 'DST' && r.net === 0 && r.qty <= 0 && trSymbol(r.symbol) === symbol)) return null;
    let all = splits.get(symbol);
    if (!all) { all = trSplits(rows, symbol, '9999-12-31'); splits.set(symbol, all); }
    const factor = trSplitFactor(all, day);
    if (!(factor > 0)) return null;
    const qty = (t.sub === 'SL' ? -1 : 1) * Math.abs(t.qty);
    const price = close * factor;
    // rounded before the sign: Math.round is not symmetric at half a cent, and a pair must net to $0
    return { qty, price, amount: (Math.sign(qty) * Math.round(Math.abs(qty) * price * 100)) / 100 };
  };
}

/**
 * The moves per account, in the order of `accounts`: its first daily value is its opening (the balance it started with,
 * put in from outside), then its bank, IRA, cash and priced share rows after that day, then one estimate for each day
 * with shares that have no price: the balance change of that day less its cash and priced share moves. A transfer between
 * two shown accounts is out of one and into the other; an account shown alone counts it as money in or out
 */
export function moneyMoves(history: History | undefined, accounts: readonly string[], rows: readonly Txn[], closeOf?: CloseOf): Move[] {
  const out: Move[] = [];
  const priceOf = sharePrices(rows, closeOf);
  accounts.forEach((account) => {
    const h = history?.[account];
    const first = h?.[0];
    if (!h || !first) return;
    out.push({ id: `${account}|opening`, account, date: first.date, kind: 'opening', amount: first.value, exact: true, desc: '' });
    // the moves whose dollars are known, which an estimate of the same balance days leaves out
    const known: Array<{ date: string; amount: number }> = [];
    // the unpriced share rows by the balance day that shows them: two days with no balance between them are one move
    const shares = new Map<number, string[]>();
    rows.forEach((t, i) => {
      if (t.account !== account || t.date <= first.date) return;
      const kind = moveKind(t);
      if (!kind) return;
      if (kind !== 'shares') {
        known.push({ date: t.date, amount: t.net });
        out.push({ id: `${account}|${i}`, account, date: t.date, kind, amount: t.net, exact: true, desc: t.desc });
        return;
      }
      const priced = priceOf(t);
      if (priced) {
        known.push({ date: t.date, amount: priced.amount });
        out.push({ id: `${account}|${i}`, account, date: t.date, kind, ...priced, exact: true, symbol: t.symbol, desc: t.desc });
        return;
      }
      const at = h.findIndex((q) => q.date >= t.date);
      if (at <= 0) return; // no balance of that day yet: suspectRows shows the row
      const symbols = shares.get(at) ?? [];
      if (t.symbol && symbols.indexOf(t.symbol) < 0) symbols.push(t.symbol);
      shares.set(at, symbols);
    });
    Array.from(shares.keys()).sort((a, b) => a - b).forEach((i) => {
      const prev = h[i - 1]!;
      const at = h[i]!;
      const moved = known.filter((m) => m.date > prev.date && m.date <= at.date).reduce((s, m) => s + m.amount, 0);
      out.push({ id: `${account}|${at.date}|shares`, account, date: at.date, kind: 'shares', amount: Math.round((at.value - prev.value - moved) * 100) / 100, exact: false, symbol: shares.get(i)!.join(', '), desc: '' });
    });
  });
  return out;
}

/** the rows after each account's opening day that are not counted: of a kind not known, or shares with no price moved
 * after the last daily value, which nothing can value yet */
export function suspectRows(history: History | undefined, accounts: readonly string[], rows: readonly Txn[], closeOf?: CloseOf): Txn[] {
  const priceOf = sharePrices(rows, closeOf);
  const span = new Map(accounts.map((n) => { const h = history?.[n] ?? []; return [n, { first: h[0]?.date, last: h[h.length - 1]?.date }] as const; }));
  return rows.filter((t) => {
    const s = span.get(t.account);
    if (!s?.first || t.date <= s.first) return false;
    return isSuspect(t) || (isShareTransfer(t) && t.date > s.last! && !priceOf(t));
  });
}

export interface Invested { opening: number; bank: number; ira: number; cash: number; shares: number; total: number; estimated: boolean }
/** the moves of [from, to] (both days in) of one account, or of all of them when `account` is null */
export function invested(moves: readonly Move[], account: string | null, from: string, to: string): Invested {
  const mine = moves.filter((m) => (account === null || m.account === account) && m.date >= from && m.date <= to);
  const sum = (kind: MoveKind): number => sumUsd(mine.filter((m) => m.kind === kind).map((m) => m.amount));
  return { opening: sum('opening'), bank: sum('bank'), ira: sum('ira'), cash: sum('cash'), shares: sum('shares'), total: sumUsd(mine.map((m) => m.amount)), estimated: mine.some((m) => !m.exact) };
}

export interface InvestedRow { account: string; invested: number | null; estimated: boolean; balance: number; pct: number | null; fidelity: number | null; diff: number | null; suspects: number }
// how far the balance is above or below the money put in; no percent without money put in to divide by
const over = (balance: number, put: number | null): number | null => (put !== null && put > 0 ? (sumUsd([balance, -put]) / put) * 100 : null);

/**
 * One row per account: what was put in up to `today` (null without a first daily value), the balance and its percent over
 * it, Fidelity's own sum (its life of the account: start + deposits - withdrawals) and the difference of the two
 */
export function investedRows(accounts: readonly Account[], moves: readonly Move[], perf: Performance | undefined, suspects: readonly Txn[], today: string): InvestedRow[] {
  return accounts.map((a) => {
    const all = moves.some((m) => m.account === a.number) ? invested(moves, a.number, '0000-01-01', today) : null;
    const put = all ? all.total : null;
    const balance = a.balance ?? 0;
    const life = perfOf(perf, [a.number], 'LIFE');
    const fidelity = life ? sumUsd([life.begin, life.deposits, -life.withdrawals]) : null;
    return {
      account: a.number, invested: put, estimated: all?.estimated ?? false, balance, pct: over(balance, put), fidelity,
      diff: put !== null && fidelity !== null ? sumUsd([put, -fidelity]) : null, suspects: suspects.filter((t) => t.account === a.number).length,
    };
  });
}

/** the rows together, the percent worked out again from the summed dollars, never an average; no percent while an
 * account has no first daily value, no number of Fidelity while an account lacks it */
export function investedTotal(rows: readonly InvestedRow[]): Omit<InvestedRow, 'account'> {
  const known = rows.filter((r) => r.invested !== null);
  const put = known.length ? sumUsd(known.map((r) => r.invested!)) : null;
  const balance = sumUsd(rows.map((r) => r.balance));
  const all = (of: (r: InvestedRow) => number | null): number | null => (rows.length && rows.every((r) => of(r) !== null) ? sumUsd(rows.map((r) => of(r)!)) : null);
  return {
    invested: put, estimated: rows.some((r) => r.estimated), balance, pct: known.length === rows.length ? over(balance, put) : null,
    fidelity: all((r) => r.fidelity), diff: all((r) => r.diff), suspects: rows.reduce((s, r) => s + r.suspects, 0),
  };
}

/** a line of the history: a counted move, or a row that is not counted with what Fidelity gave for it */
export type MoveLine = { id: string; account: string; date: string; symbol: string; qty?: number; price?: number; desc: string } & (
  | { kind: MoveKind; amount: number; exact: boolean; row?: undefined }
  | { kind: 'not-counted'; amount: null; exact: true; row: Txn });
/** the counted moves and the rows not counted as one list, the newest first */
export function moveLines(moves: readonly Move[], suspects: readonly Txn[]): MoveLine[] {
  const lines: MoveLine[] = moves.map((m) => ({ id: m.id, account: m.account, date: m.date, symbol: m.symbol ?? '', qty: m.qty, price: m.price, desc: m.desc, kind: m.kind, amount: m.amount, exact: m.exact }));
  suspects.forEach((t, i) => lines.push({ id: `${t.account}|not-counted|${i}`, account: t.account, date: t.date, symbol: t.symbol, desc: t.desc, kind: 'not-counted', amount: null, exact: true, row: t }));
  return lines.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
