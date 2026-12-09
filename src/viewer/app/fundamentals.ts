/// <reference lib="esnext" />
// The Fundamentals column of Positions (owner 2026-12-01: "opening a ticker fundamentals from our investments gh page"):
// a stock opens its ticker page in the Stocks tab of the investments site (#stocks/ticker=<T>, the shell hands it to
// Stocks). Fidelity writes a class share with a slash (BRK/B), Stocks with a dash like SEC (BRK-B). The ETFs hub has no
// ticker page yet, so an ETF or a fund gets no link (a dimmed arrow, owner 2026-12-01). The page opens in a window over
// Positions (owner: "render it right inside our positions page on top of it like we zoomed our plates"): the Stocks app
// itself in a frame, `#ticker=<T>`; the same origin as this viewer, GitHub Pages sends no frame refusal
import type { Position } from '../../shared/model';
import { kindOf } from '../../shared/security-kind';
import { stocksTicker, tvSymbol } from '../../shared/ticker-forms';

const INVESTMENTS_URL = 'https://daggerok.github.io/investments/';
export const STOCKS_URL = 'https://daggerok.github.io/Stocks/';
/** the only origin whose messages the Fundamentals window takes (the Stocks embed says how its loading goes) */
export const STOCKS_ORIGIN = new URL(STOCKS_URL).origin;
// the ETFs hub: its brands.json lists the brand repos whose feeds the price range columns read (app/price-ranges.ts)
export const ETFS_URL = 'https://daggerok.github.io/ETFs/';

/** the ticker page of a stock on the investments site, or null (not a stock, no ticker) */
export function fundamentalsUrl(p: Pick<Position, 'symbol' | 'securityType' | 'securitySubType'>): string | null {
  const t = tickerOf(p);
  return t && kindOf(p as Position) === 'stock' ? `${INVESTMENTS_URL}#stocks/ticker=${t}` : null;
}
/**
 * The same page as the Stocks app's embed mode, for the window over Positions, or null: only the ticker page over the
 * whole frame, in this viewer's theme and language (Stocks `?embed=1&theme=&lang=`, owner 2026-12-01: "make Stocks
 * ticker page embed mode for the fundamentals window"; 2026-12-02: "why we see russian lang on opened modal when our lang
 * is en?", the frame followed the language saved in Stocks)
 */
export function fundamentalsFrame(p: Pick<Position, 'symbol' | 'securityType' | 'securitySubType'>, dark = false, language: 'en' | 'ru' = 'en'): string | null {
  const t = tickerOf(p);
  return t && kindOf(p as Position) === 'stock' ? `${STOCKS_URL}?embed=1&chart=1&theme=${dark ? 'dark' : 'light'}&lang=${language}#ticker=${t}` : null;
}
/** a line the price chart can be asked for (owner 2026-12-09: "whenever we have that ticker seen, its better to be clickable"): a security row with a ticker, not the cash core position (Fidelity writes SPAXX**), not pending activity, no text that is no ticker. A mutual fund counts: TradingView lists the funds by their ticker; a symbol it does not know shows its own "no such symbol" in the frame */
export function chartable(p: { symbol?: string; kind?: string }): boolean {
  const s = (p.symbol ?? '').trim();
  if (p.kind !== undefined && p.kind !== 'position') return false;
  if (s.endsWith('**')) return false;
  return /^[A-Za-z0-9][A-Za-z0-9.\/:-]{0,11}\*?$/.test(s) && tvSymbol(s) !== '';
}
/** the ticker of any chartable security for its price chart (app/tv-chart.ts), or null */
export function chartTicker(p: Pick<Position, 'symbol'> & { kind?: string }): string | null {
  const t = chartable(p) ? tickerOf(p) : '';
  return t ? decodeURIComponent(t) : null;
}
// the Stocks app's spelling (shared/ticker-forms.ts: BRKB, BRK.B, BRK/B -> BRK-B; owner 2026-12-08: BRKB opened nothing)
function tickerOf(p: Pick<Position, 'symbol'>): string {
  const t = stocksTicker(p.symbol ?? '');
  return t ? encodeURIComponent(t) : '';
}
