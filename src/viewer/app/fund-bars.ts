/// <reference lib="esnext" />
// The Fundamentals window's scrollbar as one bar (owner 2026-12-09): the charts (one screen) and under them the whole
// Stocks ticker page, which scrolls inside its frame and says its scroll (app/embed-scroll.ts). The thumb is at the top on
// the charts, at `span` plus the page's scroll on the page, and glides between them with the window's own scroll (the page
// keeps its scroll while the charts are shown). No page scroll known: no bar
import type { PageScroll } from './embed-scroll';
import type { VerticalScroll } from './gutter-bars';

/** the window's own scroll box: its scrollTop, span = scrollHeight - clientHeight (the scrollTop of the page view), its height */
export interface FundBox { top: number; span: number; clientHeight: number }
const pageMax = (p: PageScroll): number => Math.max(0, p.height - p.clientHeight);

/** what the bars show: the window's scroll and the page's as one */
export function joinedScroll(fund: FundBox, page: PageScroll | null): VerticalScroll {
  if (!page) return { top: 0, height: fund.clientHeight, clientHeight: fund.clientHeight };
  const span = Math.max(0, fund.span);
  const max = pageMax(page);
  const top = Math.min(span, Math.max(0, fund.top));
  const on = span > 0 ? top / span : 1;
  return { top: top + Math.min(max, Math.max(0, page.top)) * on, height: fund.clientHeight + span + max, clientHeight: fund.clientHeight };
}

/** a place on the joined bar back to the two scrolls: `fund` the window's scrollTop, `page` the page's (null: no page scroll known) */
export function splitScroll(top: number, span: number, page: PageScroll | null): { fund: number; page: number | null } {
  const s = Math.max(0, span);
  const t = Math.max(0, top);
  if (!page) return { fund: Math.round(Math.min(t, s)), page: null };
  if (t <= s) return { fund: Math.round(t), page: 0 };
  return { fund: s, page: Math.round(Math.min(t - s, pageMax(page))) };
}
