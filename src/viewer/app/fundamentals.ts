/// <reference lib="esnext" />
// The Fundamentals column of Positions (owner 2026-12-01: "opening a ticker fundamentals from our investments gh page"):
// a stock opens its ticker page in the Stocks tab of the investments site (#stocks/ticker=<T>, the shell hands it to
// Stocks). Fidelity writes a class share with a slash (BRK/B), Stocks with a dash like SEC (BRK-B). The ETFs hub has no
// ticker page yet, so an ETF or a fund gets no link
import type { Position } from '../../shared/model';
import { kindOf } from './derive';

export const INVESTMENTS_URL = 'https://daggerok.github.io/investments/';

/** the ticker page of a stock on the investments site, or null (not a stock, no ticker) */
export function fundamentalsUrl(p: Pick<Position, 'symbol' | 'securityType' | 'securitySubType'>): string | null {
  const symbol = (p.symbol ?? '').trim().replace(/\*+$/, '');
  if (!symbol || kindOf(p as Position) !== 'stock') return null;
  return `${INVESTMENTS_URL}#stocks/ticker=${encodeURIComponent(symbol.replace(/[/.]/g, '-'))}`;
}
