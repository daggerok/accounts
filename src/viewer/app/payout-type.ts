/// <reference lib="esnext" />
// The payout type of a dividend (Regular, Special) from Fidelity's dividend history (owner 2026-12-27) and the payments
// to come worked out with it. A payment takes the type of the history row of its ticker and pay date; when that day has
// rows of two types, the amount per share times the shares of that day tells them apart. What nothing proves stays '',
// shown as Unknown, never guessed. Pure
import { closeSymbol } from '../../shared/closes';
import { rowsPaidOn, type DividendHistory, type DividendRow } from '../../shared/dividend-history';
import type { Dataset, Position } from '../../shared/model';
import { isIncome, isInterest, type Txn } from '../../shared/transactions';
import { STEPS, payDatesIn, perPayment } from './dividends';

export const REGULAR = 'Regular';
export const SPECIAL = 'Special';
/** no type or frequency known */
export const UNKNOWN = '';

/** the money of a payment is the money of a dividend: to 2 cents, or within half a percent (shares of a day are rounded) */
const same = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.005);
const oneType = (rows: readonly DividendRow[]): string | null => (rows.length && rows.every((r) => r.type === rows[0]!.type) ? rows[0]!.type : null);

/** the shares of a ticker in an account before `day`: the ones held now without every row from that day on */
function sharesBefore(moves: readonly Txn[], now: number, day: string): number {
  return moves.reduce((q, t) => (t.date >= day ? q - t.qty : q), now);
}

/** the types of the payments of one account and ticker posted on one day, in their order */
function typesOf(pays: readonly Txn[], rows: readonly DividendRow[], shares: (day: string) => number): string[] {
  const only = oneType(rows);
  if (only !== null && pays.length <= rows.length) return pays.map(() => only);
  if (!rows.length) return pays.map(() => UNKNOWN);
  const due = (r: DividendRow): number => r.amount * shares(r.exDate || r.payDate);
  // one type, more payments than dividends (cash and margin shares are paid apart): together they are the dividend
  if (only !== null && same(pays.reduce((s, t) => s + t.net, 0), rows.reduce((s, r) => s + due(r), 0))) return pays.map(() => only);
  const by = pays.map((t) => { const fit = rows.filter((r) => same(t.net, due(r))); return fit.length ? oneType(fit) : null; });
  if (by.every((x) => x !== null)) return by as string[];
  // the shares of that day are not known (a transfer, a short history): as many payments as dividends, the larger one is
  // the larger dividend, and only when they all come from the same number of shares
  if (pays.length === rows.length && pays.length > 1) {
    const p = pays.map((t, i) => ({ net: t.net, i })).sort((a, b) => a.net - b.net);
    const r = rows.slice().sort((a, b) => a.amount - b.amount);
    const held = p[p.length - 1]!.net / r[r.length - 1]!.amount;
    if (p.every((x, k) => same(x.net, r[k]!.amount * held))) {
      const out: string[] = [];
      p.forEach((x, k) => { out[x.i] = r[k]!.type; });
      return out;
    }
  }
  return by.map((x) => x ?? UNKNOWN);
}

/** the type of every dividend of the history of transactions; a row not in the map has none */
export function payoutTypes(rows: readonly Txn[], positions: readonly Position[], history: DividendHistory): Map<Txn, string> {
  const out = new Map<Txn, string>();
  const days = new Map<string, Txn[]>();
  const moves = new Map<string, Txn[]>();
  const push = (m: Map<string, Txn[]>, k: string, t: Txn): void => { const g = m.get(k); if (g) g.push(t); else m.set(k, [t]); };
  rows.forEach((t) => {
    const s = closeSymbol(t.symbol);
    if (!history[s]) return;
    if (isIncome(t) && !isInterest(t)) push(days, `${t.account}|${s}|${t.date}|${t.traded ?? ''}`, t);
    if (t.qty && !t.cancelled) push(moves, `${t.account}|${s}`, t);
  });
  const held = new Map<string, number>();
  positions.forEach((p) => { if (p.kind === 'position') { const k = `${p.account}|${closeSymbol(p.symbol)}`; held.set(k, (held.get(k) ?? 0) + (p.quantity ?? 0)); } });
  days.forEach((pays) => {
    const t = pays[0]!;
    const s = closeSymbol(t.symbol);
    const k = `${t.account}|${s}`;
    typesOf(pays, rowsPaidOn(history[s], t.date, t.traded), (day) => sharesBefore(moves.get(k) ?? [], held.get(k) ?? 0, day)).forEach((type, i) => out.set(pays[i]!, type));
  });
  return out;
}

/** a payment to come of one position, per share; `declared`: Fidelity gives its day and its amount */
export interface ComingPay { date: string; per: number; declared: boolean; type: string }

/** the position's pay date by the dividend history: its type, `once` when it is paid alone (a special), the per share
 * amount of the regular payments (undefined: none known) and the newest regular row */
function readPay(p: Position, per: number, rows: readonly DividendRow[]): { type: string; once: boolean; regular: number | undefined; last: DividendRow | undefined } {
  const day = rows.filter((r) => r.payDate === p.payDate);
  const equal = (r: DividendRow): boolean => p.dividendAmount !== undefined && Math.abs(r.amount - p.dividendAmount) < 0.00005;
  const type = oneType(day.filter(equal)) ?? oneType(day) ?? UNKNOWN;
  const last = rows.find((r) => r.type === REGULAR); // newest first
  if (type === REGULAR || type === UNKNOWN || (type !== SPECIAL && !last)) {
    // the amount of a special beside the day of a regular one: the regular dividend's own amount
    const same = day.find((r) => r.type === REGULAR);
    const own = same && !equal(same) && rows.some((r) => r.type === SPECIAL && equal(r)) ? same.amount : per;
    return { type, once: false, regular: own, last };
  }
  return { type, once: true, regular: last?.amount, last };
}

/**
 * The payments to come of a position in [from, to]: Fidelity's pay date, then the later ones stepped from it by the
 * frequency. A special dividend is paid once: when the position's pay date is the one of a special (by the dividend
 * history; also any other type of a ticker that has regular ones), that payment stays alone and the steps go on from the last regular dividend, its day and its amount; with
 * no regular one known nothing is stepped
 */
export function comingPays(p: Position, history: DividendHistory, from: string, to: string): ComingPay[] {
  const per = perPayment(p);
  if (!p.payDate || per === undefined) return [];
  const step = STEPS[p.paymentFrequency ?? ''];
  const { type, once, regular, last } = readPay(p, per, history[closeSymbol(p.symbol)] ?? []);
  const declared = p.dividendAmount !== undefined;
  if (!once) return payDatesIn(p.payDate, step, from, to).map((date) => (date === p.payDate ? { date, per: regular!, declared, type: declared ? type : type || REGULAR } : { date, per: regular!, declared: false, type: type || REGULAR }));
  const alone: ComingPay[] = p.payDate >= from && p.payDate <= to ? [{ date: p.payDate, per, declared, type }] : [];
  return alone.concat(last ? payDatesIn(last.payDate, step, from, to).map((date) => ({ date, per: last.amount, declared: date === last.payDate, type: REGULAR })) : []);
}

/**
 * The dataset with `nextRegular` on the positions whose dividend is not the one that repeats (a special): what the
 * yields and DRIP take (app/dividends.ts regularAmount); 0 when no regular one is known. The same object when nothing
 * changes, with no history too
 */
export function withRegular(ds: Dataset | null, history: DividendHistory | undefined): Dataset | null {
  if (!ds || !history) return ds;
  let changed = false;
  const positions = ds.positions.map((p) => {
    const rows = history[closeSymbol(p.symbol)];
    if (p.kind !== 'position' || !p.payDate || p.dividendAmount === undefined || !rows) return p;
    const { regular } = readPay(p, p.dividendAmount, rows);
    if (regular === p.dividendAmount) return p;
    changed = true;
    return { ...p, nextRegular: regular ?? 0 };
  });
  return changed ? { ...ds, positions } : ds;
}
