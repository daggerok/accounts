/// <reference lib="esnext" />
import { useCallback, useMemo } from 'react';
import type { Account, Position } from '../../shared/model';
import { qualifiedBySymbol, shelterOf } from '../../shared/tax';
import { goodTax, guessQualified, holdersOf, symbolTax, symbolTaxHint, symbolTaxText } from '../app/qualified';
import { transactions } from '../app/data';
import { t } from '../app/i18n';
import { useStore } from './useStore';

export interface SymbolTaxTag { text: string; hint: string; good: boolean }
type Taxed = Parameters<typeof guessQualified>[0] & { symbol: string };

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
    const guess = guessQualified(p);
    return { text: symbolTaxText(q, own, t, guess), hint: symbolTaxHint(p.symbol, q, own, t, guess), good: goodTax(symbolTax(q, own, guess)) };
  }, [qualified, holders]);
}
