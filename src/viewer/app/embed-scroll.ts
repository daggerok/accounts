/// <reference lib="esnext" />
// The scroll of the Stocks ticker page for the Fundamentals window's bars (owner 2026-12-09: "in this window I cannot see
// vertical scroll on both sides, while in settings we have selected this"). The page scrolls inside its frame, so it says
// its scroll in a `stocks-embed` message ({ scroll: { top, height, clientHeight } }) to a host that said `bars: 'host'`
// (app/embed-tabs.ts hostHead), and takes `{ scroll: top }` words (`stocks-host`) from a drag of the bar. A Stocks build
// from before this says no scroll: the window draws no bar
import { HOST_SOURCE } from './embed-tabs';

/** the page's own scroll: scrollTop, scrollHeight and clientHeight of its scrolling box, whole px */
export interface PageScroll { top: number; height: number; clientHeight: number }

const EMBED_SOURCE = 'stocks-embed';
/** no number of a message is taken above this */
export const MAX_SCROLL = 10_000_000;
const px = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_SCROLL ? Math.round(v) : null);

/**
 * The scroll a Stocks embed message says for `ticker`: null for another origin than `allowed`, another kind of message
 * or bad numbers; 'away' for any Stocks message of another ticker (a company opened from inside the page: its scroll is
 * not this window's). The caller also checks that it came from its own frame (event.source)
 */
export function readEmbedScroll(data: unknown, origin: string, ticker: string, allowed: string): PageScroll | 'away' | null {
  if (origin !== allowed || !data || typeof data !== 'object') return null;
  const m = data as { source?: unknown; ticker?: unknown; scroll?: unknown };
  if (m.source !== EMBED_SOURCE || typeof m.ticker !== 'string') return null;
  if (m.ticker.toUpperCase() !== ticker.toUpperCase()) return 'away';
  if (!m.scroll || typeof m.scroll !== 'object') return null;
  const s = m.scroll as { top?: unknown; height?: unknown; clientHeight?: unknown };
  const top = px(s.top);
  const height = px(s.height);
  const clientHeight = px(s.clientHeight);
  if (top === null || height === null || clientHeight === null || clientHeight < 1) return null;
  return { top, height, clientHeight };
}

/** a drag or a press on the window's bar: the page scrolls to `top` */
export const hostScroll = (ticker: string, top: number): { source: 'stocks-host'; ticker: string; scroll: number } => ({ source: HOST_SOURCE, ticker: ticker.toUpperCase(), scroll: Math.max(0, Math.round(top)) });
/** the same scroll again, so a repeated message draws nothing new */
export const samePage = (a: PageScroll | null, b: PageScroll | null): boolean => a === b || (!!a && !!b && a.top === b.top && a.height === b.height && a.clientHeight === b.clientHeight);
