/// <reference lib="esnext" />
// The Fundamentals column of Positions (owner 2026-12-01: "opening a ticker fundamentals from our investments gh page"):
// a stock opens its ticker page in the Stocks tab of the investments site (#stocks/ticker=<T>, the shell hands it to
// Stocks). Fidelity writes a class share with a slash (BRK/B), Stocks with a dash like SEC (BRK-B). The ETFs hub has no
// ticker page yet, so an ETF or a fund gets no link (a dimmed arrow, owner 2026-12-01). The page opens in a window over
// Positions (owner: "render it right inside our positions page on top of it like we zoomed our plates"): the Stocks app
// itself in a frame, `#ticker=<T>`; the same origin as this viewer, GitHub Pages sends no frame refusal
import type { Position } from '../../shared/model';
import { kindOf } from '../../shared/security-kind';
import { stocksTicker } from '../../shared/ticker-forms';

export const INVESTMENTS_URL = 'https://daggerok.github.io/investments/';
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
/** a security with a ticker but no page yet (an ETF, a fund): the column shows a dimmed arrow */
export const fundamentalsLater = (p: Pick<Position, 'symbol' | 'securityType' | 'securitySubType' | 'kind'>): boolean =>
  p.kind === 'position' && !!tickerOf(p) && kindOf(p as Position) !== 'stock';
/** the ticker of a stock for its price chart (app/tv-chart.ts), or null: not a stock, no ticker */
export function fundamentalsTicker(p: Pick<Position, 'symbol' | 'securityType' | 'securitySubType'>): string | null {
  const t = tickerOf(p);
  return t && kindOf(p as Position) === 'stock' ? decodeURIComponent(t) : null;
}
// the Stocks app's spelling (shared/ticker-forms.ts: BRKB, BRK.B, BRK/B -> BRK-B; owner 2026-12-08: BRKB opened nothing)
function tickerOf(p: Pick<Position, 'symbol'>): string {
  const t = stocksTicker(p.symbol ?? '');
  return t ? encodeURIComponent(t) : '';
}

/**
 * whether this link opens its window by itself after a reload (owner 2026-12-03: "when I do refresh and charts was opened,
 * please save the state and open as it was"): the window of `saved` (the symbol kept while a window was open, '' none)
 * was open, this link is of that symbol, and no other link of it opened it already (a symbol has a link in each of its
 * rows and on the 52-week card)
 */
export const reopens = (saved: string, symbol: string, taken: boolean): boolean => !!saved && saved === symbol && !taken;
