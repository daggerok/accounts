/// <reference lib="esnext" />
import { useCallback, useMemo } from 'react';
import type { Account, Position } from '../../shared/model';
import { qualifiedBySymbol, shelterOf } from '../../shared/tax';
import { taxTone, type TaxTone, guessQualified, holdersOf, paysDividend, symbolTax, symbolTaxHint, symbolTaxText, taxSide } from '../app/qualified';
import type { TaxSide } from '../app/pair';
import { transactions } from '../app/data';
import { t } from '../app/i18n';
import { useStore } from './useStore';

export interface SymbolTaxTag { text: string; hint: string; tone: TaxTone }
type Taxed = Parameters<typeof guessQualified>[0] & Partial<Pick<Position, 'estAnnualIncome' | 'exDate'>> & { symbol: string };
/** a security that pays no dividend and never paid one here: -- instead of a word (owner 2026-11-29: "Amazon has no
 * dividends, nothing should be there"; 2026-12-01: "if there were no payments at all then there are no dividends, and
 * we use --"; a dividend expected but not received or not marked by Fidelity yet stays Likely until the tax info marks it) */
const noDividend = (p: Taxed, q: unknown): boolean => !q && !paysDividend(p);

/**
 * How a ticker's dividends are taxed, one rule for every place that shows it (owner 2026-11-30: the Upcoming dividends
 * card showed it, its ⤢ table did not): from the marked payments of the transactions history, who holds the ticker among
 * the shown accounts (held only in Roth accounts: tax-free) and the estimate for a ticker with no payment yet
 * (app/qualified.ts). `only`: one account's own word (a line of an account under its ticker)
 */
export function useSymbolTax(accounts: readonly Account[], ps: readonly Position[]): (p: Taxed, only?: Account) => SymbolTaxTag {
  const txns = useStore(transactions);
  const qualified = useMemo(() => qualifiedBySymbol(txns?.rows ?? []), [txns]);
  const holders = useMemo(() => holdersOf(ps, new Map(accounts.map((a) => [a.number, shelterOf(a)] as [string, ReturnType<typeof shelterOf>]))), [ps, accounts]);
  return useCallback((p: Taxed, only?: Account): SymbolTaxTag => {
    const own = only ? [shelterOf(only)] : holders.get(p.symbol) ?? [];
    const q = qualified.get(p.symbol);
    if (noDividend(p, q)) return { text: '--', hint: t('{symbol} pays no dividend', { symbol: p.symbol }), tone: 'plain' };
    const guess = guessQualified(p);
    return { text: symbolTaxText(q, own, t, guess), hint: symbolTaxHint(p.symbol, q, own, t, guess), tone: taxTone(symbolTax(q, own, guess)) };
  }, [qualified, holders]);
}

/** the side of a security for the reports' Qualified and Ordinary filter, whoever holds it (app/qualified.ts taxSide) */
export function useTaxSide(): (p: Taxed) => TaxSide | null {
  const txns = useStore(transactions);
  const qualified = useMemo(() => qualifiedBySymbol(txns?.rows ?? []), [txns]);
  return useCallback((p: Taxed) => (noDividend(p, qualified.get(p.symbol)) ? null : taxSide(qualified.get(p.symbol), guessQualified(p))), [qualified]);
}
