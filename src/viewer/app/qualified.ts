/// <reference lib="esnext" />
// How a dividend is taxed, shown wherever a dividend is (owner 2026-11-28: on Summary, on Positions "according to a
// history" and on Activity) and never left empty (owner 2026-11-29: "we must have always values"): the mark Fidelity's
// tax info put on the payment (shared/tax.ts), or the reason there is none. One place for the words of all three pages
import type { TaxSide } from './pair';
import type { Position } from '../../shared/model';
import type { Qualified, QualifiedOf, Shelter } from '../../shared/tax';
import { yieldRate } from './derive';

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
// a non-qualified dividend is named Ordinary, what it is taxed as (owner 2026-12-01: "instead of using Likely
// non-qualified or Non-qualified, use Ordinary"), the estimate Likely ordinary (owner: "Likely ordinary is fine")
const WORDS: Record<TaxKind, string> = { yes: 'Qualified', no: 'Ordinary', free: 'Tax-free', deferred: 'Tax-deferred', pending: 'Pending', interest: 'Interest', none: 'No data' };
export const taxKindText = (kind: TaxKind, say: Say): string => say(WORDS[kind]);

/**
 * A security among some holders (the accounts that hold it, each tax-free, tax-deferred or taxable = null), the
 * owner's rules of 2026-11-29:
 * - held only in sheltered accounts: tax-free (or tax-deferred when one of them is)
 * - one payment that Fidelity's tax info marks qualified is enough: Qualified, for sure
 * - only non-qualified payments so far do not settle it (the holding period may not have passed): an estimate from
 *   what the security is, and the same estimate when it never paid here
 * - nothing to estimate from: no data
 */
export type SymbolTax = TaxKind | 'likelyYes' | 'likelyNo';
export function symbolTax(q: QualifiedOf | undefined, holders: ReadonlyArray<Shelter | null>, guess: Qualified | null = null): SymbolTax {
  if (holders.length && holders.every((h) => h !== null)) return holders.every((h) => h === 'free') ? 'free' : 'deferred';
  // some payments qualified and some not: likely as the bigger part (owner 2026-12-01: "if some portion is qualified and
  // some not then we can say likely for biggest portion"); all marked qualified: qualified for sure
  if (q && q.yes > 0) return q.no === 0 ? 'yes' : q.yes >= q.no ? 'likelyYes' : 'likelyNo';
  // non-qualified although the shares were held long enough: ordinary for sure, no estimate (owner 2026-12-01)
  if (q && q.held > 0) return 'no';
  if (guess === 'yes') return 'likelyYes';
  // paid, and never as qualified: likely not, whatever the security is
  return guess === 'no' || q ? 'likelyNo' : 'none';
}
/**
 * The side of a security's dividends on the reports' Qualified and Ordinary filter (owner 2026-12-01), whoever holds it:
 * qualified (marked, or likely), ordinary (likely: only non-qualified payments, or what the security is), null when
 * there is nothing to say (no dividend history, nothing to estimate from)
 */
export function taxSide(q: QualifiedOf | undefined, guess: Qualified | null): TaxSide | null {
  const kind = symbolTax(q, [null], guess);
  return kind === 'yes' || kind === 'likelyYes' ? 'qualified' : kind === 'likelyNo' || kind === 'no' ? 'ordinary' : null;
}
export function symbolTaxText(q: QualifiedOf | undefined, holders: ReadonlyArray<Shelter | null>, say: Say, guess: Qualified | null = null): string {
  const kind = symbolTax(q, holders, guess);
  if (kind === 'likelyYes') return say('Likely qualified');
  if (kind === 'likelyNo') return say('Likely ordinary');
  return taxKindText(kind, say);
}
/** the colour group of a tax kind: tax-free, qualified (sure or likely), ordinary (sure or likely), the rest quiet (ui/taxTone.ts draws it) */
export type TaxTone = 'free' | 'qualified' | 'ordinary' | 'plain';
export const taxTone = (kind: SymbolTax): TaxTone => (kind === 'free' ? 'free' : kind === 'yes' || kind === 'likelyYes' ? 'qualified' : kind === 'no' || kind === 'likelyNo' ? 'ordinary' : 'plain');

// a fund that pays out of option premiums, bonds, commodities or a hedge: ordinary income, not qualified dividends
const ORDINARY_FUND = /derivative income|hedged|option|covered call|buy-?write|premium income|commodit|bond|treasury|muni|preferred|loan|credit|money market|currency|leveraged|inverse|trading|real estate/i;
// a fund of stocks outside the US: its dividends are qualified only in part
const FOREIGN_FUND = /foreign|international|emerging|world|global|region|china|japan|india|europe|pacific|latin/i;
// Morningstar's categories of plain US stock funds: the size and style boxes and the sectors
const US_STOCK_FUND = /^(large|mid-cap|small) (blend|growth|value)$|^(technology|communications|consumer cyclical|consumer defensive|financial|health|industrials|utilities|equity energy|natural resources)$/i;
/** a fund that yields this much a year or more pays mostly ordinary income (owner: "4 and more, well, 5 and more") */
export const HIGH_YIELD_PCT = 5;
const DEPOSITARY = /\b(ADR|ADS)\b|\bSPON(SORED)?\b|DEPOSITARY/i;

/**
 * An estimate of a security's dividends from what it is (owner 2026-11-29), for when Fidelity's tax info does not settle
 * it: qualified for a US common stock that is not a depositary receipt and for a plain US stock fund; non-qualified for
 * a real estate trust and for any other fund (option strategies, a yield of 5% or more, foreign stocks, bonds,
 * commodities: "ETFs usually likely non qualified"); nothing for a depositary receipt and for what is neither
 */
export function guessQualified(p: Partial<Pick<Position, 'securityType' | 'securitySubType' | 'sector' | 'industry' | 'description' | 'distRate' | 'dividendAmount' | 'lastPrice' | 'paymentFrequency'>> & { fields?: Position['fields'] }): Qualified | null {
  const name = p.description ?? '';
  if (/REIT|real estate investment trust/i.test(`${p.securitySubType ?? ''} ${p.industry ?? ''}`) || /^real estate$/i.test(p.sector ?? '')) return 'no';
  if (p.securityType === 'Equity') return DEPOSITARY.test(name) ? null : 'yes';
  if (p.securityType !== 'Exchange Traded') return null;
  const category = String(p.fields?.morningstar_category ?? '');
  const rate = yieldRate(p);
  if (ORDINARY_FUND.test(`${category} ${name}`) || FOREIGN_FUND.test(category) || (rate !== undefined && rate >= HIGH_YIELD_PCT)) return 'no';
  return US_STOCK_FUND.test(category.trim()) ? 'yes' : 'no';
}

/** the same in whole words, for a tooltip that stands on its own */
export function symbolTaxHint(symbol: string, q: QualifiedOf | undefined, holders: ReadonlyArray<Shelter | null>, say: Say, guess: Qualified | null = null): string {
  const kind = symbolTax(q, holders, guess);
  const paid = q ? q.yes + q.no : 0;
  if (kind === 'free') return say('{symbol} is held only in tax-free accounts (Roth, HSA): its dividends are not taxed', { symbol });
  if (kind === 'deferred') return say('{symbol} is held only in retirement accounts: its dividends are taxed when the money is taken out, not as they are paid', { symbol });
  if (kind === 'yes') return say("{symbol}: all {n} of its dividend payments are qualified by Fidelity's tax info; this year's are preliminary until the 1099", { symbol, n: paid });
  if ((kind === 'likelyYes' || kind === 'likelyNo') && q && q.yes > 0) return say("{symbol}: {yes} of its {n} dividend payments are qualified by Fidelity's tax info and {no} non-qualified: likely as the bigger part", { symbol, yes: q.yes, no: q.no, n: paid });
  if (kind === 'likelyYes') return say("{symbol}: an estimate. Fidelity's tax info marks none of its {n} dividend payments qualified yet; a US common stock and a plain US stock fund usually pay qualified dividends once the shares are held long enough", { symbol, n: paid });
  if (kind === 'no') return say("{symbol}: {n} of its dividend payments are non-qualified by Fidelity's tax info although the shares were held 121 days or more before them, so the holding period was not the reason: it pays ordinary dividends", { symbol, n: q!.held });
  if (kind === 'likelyNo') return say("{symbol}: an estimate. Fidelity's tax info marks none of its {n} dividend payments qualified yet; real estate trusts and funds with option strategies, a yield of 5% or more, foreign stocks, bonds or commodities usually pay non-qualified dividends", { symbol, n: paid });
  return say("{symbol}: Fidelity's tax info lists no dividend payment of it yet", { symbol });
}

/** a security that pays a dividend, as far as Fidelity's grid tells: an amount, a rate, an income estimate or an ex date */
export const paysDividend = (p: Pick<Position, 'dividendAmount' | 'distRate' | 'estAnnualIncome' | 'exDate'>): boolean =>
  (p.dividendAmount ?? 0) > 0 || (p.distRate ?? 0) > 0 || (p.estAnnualIncome ?? 0) > 0 || !!p.exDate;

/** the field of a position the Positions column reads (app/position-columns.ts qualifiedDiv), and its colour group (taxTone) */
export const QUALIFIED_FIELD = 'dividends_qualified';
export const QUALIFIED_TONE_FIELD = 'dividends_qualified_tone';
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
    const guess = guessQualified(p);
    return { ...p, fields: { ...p.fields, [QUALIFIED_FIELD]: symbolTaxText(by.get(p.symbol), own, say, guess), [QUALIFIED_TONE_FIELD]: taxTone(symbolTax(by.get(p.symbol), own, guess)) } };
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

/**
 * The money of some payments by how it is taxed (owner 2026-12-02: the Activity totals were "not full info, lets add
 * ordinary and taxfree"): tax-free, tax-deferred, qualified, ordinary, interest, pending and no data, in that order, only
 * the kinds with money
 */
export const TAX_ORDER: readonly TaxKind[] = ['free', 'deferred', 'yes', 'no', 'interest', 'pending', 'none'];
export function taxTotals(lines: ReadonlyArray<{ tax: TaxKind; amount?: number }>): Array<{ kind: TaxKind; usd: number }> {
  const sum = new Map<TaxKind, number>();
  lines.forEach((l) => sum.set(l.tax, (sum.get(l.tax) ?? 0) + (l.amount ?? 0)));
  return TAX_ORDER.map((kind) => ({ kind, usd: Math.round((sum.get(kind) ?? 0) * 100) / 100 })).filter((x) => x.usd !== 0);
}
