/// <reference lib="esnext" />
// How a dividend is taxed, shown wherever a dividend is (owner 2026-11-28: on Summary, on Positions "according to a
// history" and on Activity) and never left empty (owner 2026-11-29: "we must have always values"): the mark Fidelity's
// tax info put on the payment (shared/tax.ts), or the reason there is none. One place for the words of all three pages
import type { Position } from '../../shared/model';
import type { Qualified, QualifiedOf, Shelter } from '../../shared/tax';

type Say = (key: string, params?: Record<string, string | number>) => string;
/**
 * What one payment is for the taxes: in a tax-free or tax-deferred account that, whatever the payment (owner: "even if
 * its roth ... not empty value"); else pending, interest, qualified or non-qualified by Fidelity's mark, and `none` when
 * Fidelity lists no such payment (its tax info of that year was not read yet, or it is not a dividend of form 1099-DIV)
 */
export type TaxKind = 'yes' | 'no' | 'free' | 'deferred' | 'pending' | 'interest' | 'none';
export function paymentTax(line: { qualified?: Qualified; pending: boolean; kind: 'dividend' | 'interest' }, shelter: Shelter | null): TaxKind {
  if (shelter) return shelter;
  if (line.pending) return 'pending';
  if (line.qualified) return line.qualified;
  return line.kind === 'interest' ? 'interest' : 'none';
}
const WORDS: Record<TaxKind, string> = { yes: 'Qualified', no: 'Non-qualified', free: 'Tax-free', deferred: 'Tax-deferred', pending: 'Pending', interest: 'Interest', none: 'No data' };
export const taxKindText = (kind: TaxKind, say: Say): string => say(WORDS[kind]);

/**
 * A security among some holders (the accounts that hold it, each tax-free, tax-deferred or taxable = null): held only
 * in sheltered accounts it is tax-free (or tax-deferred when one of them is); else what its marked payments say, the
 * mixed kind naming how many of them were qualified; else no data
 */
export type SymbolTax = TaxKind | 'mixed' | 'likelyYes' | 'likelyNo';
export function symbolTax(q: QualifiedOf | undefined, holders: ReadonlyArray<Shelter | null>, guess: Qualified | null = null): SymbolTax {
  if (holders.length && holders.every((h) => h !== null)) return holders.every((h) => h === 'free') ? 'free' : 'deferred';
  if (q) return q.kind;
  return guess === 'yes' ? 'likelyYes' : guess === 'no' ? 'likelyNo' : 'none';
}
export function symbolTaxText(q: QualifiedOf | undefined, holders: ReadonlyArray<Shelter | null>, say: Say, guess: Qualified | null = null): string {
  const kind = symbolTax(q, holders, guess);
  if (kind === 'mixed') return say('Qualified {yes} of {n}', { yes: q!.yes, n: q!.yes + q!.no });
  if (kind === 'likelyYes') return say('Likely qualified');
  if (kind === 'likelyNo') return say('Likely non-qualified');
  return taxKindText(kind, say);
}
/** qualified, tax-free or likely qualified: the kinds drawn in the gain colour */
export const goodTax = (kind: SymbolTax): boolean => kind === 'yes' || kind === 'free' || kind === 'likelyYes';

/**
 * A security with no payment in Fidelity's tax info yet (it never paid in these accounts: owner 2026-11-29, CDE before
 * its first dividend, "we still should know if its paying qualified or not"): an estimate from what it is, said as
 * one. A common stock's dividend is usually qualified; a real estate trust's is not. Funds and everything else are
 * not guessed: a fund passes on whatever it holds
 */
export function guessQualified(p: Pick<Position, 'securityType' | 'securitySubType' | 'sector' | 'industry'>): Qualified | null {
  const reit = /REIT|real estate investment trust/i.test(`${p.securitySubType ?? ''} ${p.industry ?? ''}`) || /^real estate$/i.test(p.sector ?? '');
  if (reit) return 'no';
  return p.securityType === 'Equity' ? 'yes' : null;
}
/** the same in whole words, for a tooltip that stands on its own */
export function symbolTaxHint(symbol: string, q: QualifiedOf | undefined, holders: ReadonlyArray<Shelter | null>, say: Say, guess: Qualified | null = null): string {
  const kind = symbolTax(q, holders, guess);
  if (kind === 'likelyYes') return say("{symbol}: an estimate. Fidelity's tax info lists no dividend payment of it yet; the dividend of a common stock is usually qualified", { symbol });
  if (kind === 'likelyNo') return say("{symbol}: an estimate. Fidelity's tax info lists no dividend payment of it yet; the dividend of a real estate trust is usually non-qualified", { symbol });
  if (kind === 'free') return say('{symbol} is held only in tax-free accounts (Roth, HSA): its dividends are not taxed', { symbol });
  if (kind === 'deferred') return say('{symbol} is held only in retirement accounts: its dividends are taxed when the money is taken out, not as they are paid', { symbol });
  if (!q) return say("{symbol}: Fidelity's tax info lists no dividend payment of it yet", { symbol });
  return say("{symbol}: {yes} qualified and {no} non-qualified dividend payments, by Fidelity's tax info; this year's are preliminary until the 1099", { symbol, yes: q.yes, no: q.no });
}

/** a security that pays a dividend, as far as Fidelity's grid tells: an amount, a rate, an income estimate or an ex date */
export const paysDividend = (p: Pick<Position, 'dividendAmount' | 'distRate' | 'estAnnualIncome' | 'exDate'>): boolean =>
  (p.dividendAmount ?? 0) > 0 || (p.distRate ?? 0) > 0 || (p.estAnnualIncome ?? 0) > 0 || !!p.exDate;

/** the field of a position the Positions column reads (app/position-columns.ts qualifiedDiv) */
export const QUALIFIED_FIELD = 'dividends_qualified';
/**
 * The positions with that field filled, never empty: a position of a sheltered account says so, any other what its
 * ticker's marked payments say, or an estimate when it has none. A merged line (one ticker over several accounts) carries no single account: it takes
 * the accounts that hold the ticker. Cash and pending rows are left alone, and so is a security that pays no dividend
 * and never paid one here (owner 2026-11-29: "Amazon has no dividends, nothing should be there"): no kind, no estimate
 */
export function withQualified(ps: Position[], by: Map<string, QualifiedOf>, shelters: Map<string, Shelter | null>, say: Say): Position[] {
  const holders = holdersOf(ps, shelters);
  return ps.map((p) => {
    if (p.kind !== 'position' || (!by.has(p.symbol) && !paysDividend(p))) return p;
    const own = shelters.has(p.account) ? [shelters.get(p.account) ?? null] : holders.get(p.symbol) ?? [];
    return { ...p, fields: { ...p.fields, [QUALIFIED_FIELD]: symbolTaxText(by.get(p.symbol), own, say, guessQualified(p)) } };
  });
}
/** per ticker, the shelter of every account that holds it */
export function holdersOf(ps: readonly Position[], shelters: Map<string, Shelter | null>): Map<string, Array<Shelter | null>> {
  const out = new Map<string, Array<Shelter | null>>();
  ps.forEach((p) => {
    if (p.kind !== 'position' || !shelters.has(p.account)) return;
    const list = out.get(p.symbol);
    if (list) list.push(shelters.get(p.account) ?? null); else out.set(p.symbol, [shelters.get(p.account) ?? null]);
  });
  return out;
}
