/// <reference lib="esnext" />
// The Stocks ticker page in the Fundamentals window says which ticker it shows when a company is opened from inside it (a
// peer, a similar one, the search, back): `{ type: 'stocks:ticker', ticker, name }` (Stocks core/ticker embedTicker; owner
// 2026-12-09: "it should open new ticker if I click on new ticker"). The caller also checks origin and event.source

export interface StocksTicker { ticker: string; name: string }

// Stocks spells a ticker like SEC: letters and digits, a dash for a class share (BRK-B)
const SYMBOL = /^[A-Z0-9][A-Z0-9-]{0,11}$/;

/** the ticker a message says, upper case, with the company name (empty when unknown); null for anything else */
export function readStocksMessage(data: unknown): StocksTicker | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as { type?: unknown; ticker?: unknown; name?: unknown };
  if (m.type !== 'stocks:ticker' || typeof m.ticker !== 'string') return null;
  const ticker = m.ticker.trim().toUpperCase();
  if (!SYMBOL.test(ticker)) return null;
  const name = typeof m.name === 'string' ? m.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  return { ticker, name };
}
