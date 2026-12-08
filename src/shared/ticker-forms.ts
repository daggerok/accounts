/// <reference lib="esnext" />
// How other sites spell a ticker Fidelity writes its own way, one table for every use (owner 2026-12-08: "BRKB or BRK-B or
// BRK.B or BRK/B (check how did we implemented watchlist, where we have specified which tickers might required specific
// exchange ...)"): the watchlist export (app/watchlist.ts), the Stocks ticker page and the TradingView charts of the
// ticker window (app/fundamentals.ts, app/tv-chart.ts). The feeds keep their own lookup (shared/price-ranges.ts
// rangeTickers: BRKB -> BRK-B). Framework free

/**
 * The tickers that need a second spelling (scio-examples' BuildFidelityAccountsWatchlistScioApp and fidelity-reports
 * `TICKER_ALIASES`; owner 2026-12-01: "watch list is not producing anymore BRK.B from NYSE, instead we see BRKB which is
 * from BYMA"): Fidelity writes BRKB, TradingView finds that on BYMA and the NYSE share as NYSE:BRK.B (owner 2026-12-08,
 * TradingView's search: BRK.B alone has two more exchanges); a few foreign names need their US exchange. The last spelling of each is the US listing as TradingView writes it
 */
export const TICKER_ALIASES: Record<string, readonly string[]> = {
  BRKB: ['BRKB', 'NYSE:BRK.B'], 'BRK.B': ['BRKB', 'NYSE:BRK.B'], 'BRK/B': ['BRKB', 'NYSE:BRK.B'],
  TTE: ['TTE', 'NYSE:TTE'], 'NYSE:TTE': ['TTE', 'NYSE:TTE'],
  BNS: ['BNS', 'NYSE:BNS'], 'NYSE:BNS': ['BNS', 'NYSE:BNS'],
  PTC: ['PTC', 'NASDAQ:PTC'], 'NASDAQ:PTC': ['PTC', 'NASDAQ:PTC'],
  OR: ['OR', 'NYSE:OR'], 'NYSE:OR': ['OR', 'NYSE:OR'],
  MC: ['MC', 'NYSE:MC'], 'NYSE:MC': ['MC', 'NYSE:MC'],
  AMP: ['AMP', 'NYSE:AMP'], 'NYSE:AMP': ['AMP', 'NYSE:AMP'],
};

const clean = (symbol: string): string => (symbol ?? '').trim().toUpperCase().replace(/\*+$/, '');
/** the US listing of a ticker in the table, as TradingView writes it (BRKB -> BRK.B, TTE -> NYSE:TTE), else null */
const usForm = (s: string): string | null => { const a = TICKER_ALIASES[s]; return a ? a[a.length - 1]! : null; };

/** TradingView's symbol: the US listing of the table (any spelling of it, BRK-B too), else a class share with a dot */
export const tvSymbol = (ticker: string): string => { const s = clean(ticker); const dotted = s.replace(/[/-]/g, '.'); return usForm(s) ?? usForm(dotted) ?? dotted; };

/** the Stocks app's ticker (as SEC writes it): a class share with a dash (BRKB, BRK.B, BRK/B -> BRK-B), no exchange */
export const stocksTicker = (symbol: string): string => { const s = clean(symbol); return (usForm(s) ?? s).replace(/^[A-Z]+:/, '').replace(/[/.]/g, '-'); };
