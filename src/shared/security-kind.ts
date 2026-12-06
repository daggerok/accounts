/// <reference lib="esnext" />
// What a held security is, by Fidelity's security type: the viewer's ETFs and Stocks choices and the userscript's price
// ranges read (only the 'other' kind is asked from Fidelity's price history: userscript/ranges-sync.ts). Framework free
import type { Position } from './model';

/**
 * ETF or stock (owner 2026-11-24: movers of All, ETFs or Stocks): Fidelity's security type Exchange Traded is an ETF,
 * Equity and REITs are stocks; mutual funds and the rest count only in All
 */
export function kindOf(p: Pick<Position, 'securityType' | 'securitySubType'>): 'etf' | 'stock' | 'other' {
  if (p.securityType === 'Exchange Traded') return 'etf';
  if (p.securityType === 'Equity' || /REIT/i.test(p.securitySubType ?? '')) return 'stock';
  return 'other';
}
