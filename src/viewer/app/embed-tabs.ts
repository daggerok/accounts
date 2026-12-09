/// <reference lib="esnext" />
// The sections of the Stocks ticker page drawn in the Fundamentals window head (owner 2026-12-08: "we want to have "CBOE
// ↗", then "Cboe Global Markets, Inc.", then in a middle "Chart | Fundamentals" options and then finally these chips ...
// and then [✕] to the very right end"). The page in the frame says its tabs in a `stocks-embed` message (Stocks core/ticker
// embedTabs); the window answers "I draw the head" (`stocks-host`, head: 'tabs'), Stocks hides its own title and strip and
// says `hosted: true`, and only then the head draws the strip, so it is never shown twice nor missing. A click on a head
// pill asks the page to jump there (`stocks-host`, tab). A Stocks build from before this says no tabs: the head stays as it
// was. A company opened from inside the page is another ticker: the head strip goes away ('away')

export interface EmbedTab { id: string; label: string }
export interface EmbedTabs { name: string; tabs: EmbedTab[]; active: string; hosted: boolean }

const EMBED_SOURCE = 'stocks-embed';
export const HOST_SOURCE = 'stocks-host';
/** at most this many tabs are taken from a message */
export const MAX_TABS = 24;
const TAB_ID = /^[a-z]{1,20}$/;

/**
 * The tabs a Stocks embed message says for `ticker`: null for another origin than `allowed`, another kind of message (a
 * state or a go has no tabs); 'away' for another ticker (a company opened from inside the page). The caller also checks
 * that it came from its own frame (event.source). Labels are drawn as React text, never as HTML
 */
export function readEmbedTabs(data: unknown, origin: string, ticker: string, allowed: string): EmbedTabs | 'away' | null {
  if (origin !== allowed || !data || typeof data !== 'object') return null;
  const m = data as { source?: unknown; ticker?: unknown; name?: unknown; tabs?: unknown; active?: unknown; hosted?: unknown };
  if (m.source !== EMBED_SOURCE || typeof m.ticker !== 'string' || !Array.isArray(m.tabs)) return null;
  if (m.ticker.toUpperCase() !== ticker.toUpperCase()) return 'away';
  const tabs: EmbedTab[] = [];
  for (const item of m.tabs as unknown[]) {
    if (tabs.length >= MAX_TABS) break;
    if (!item || typeof item !== 'object') continue;
    const { id, label } = item as { id?: unknown; label?: unknown };
    if (typeof id !== 'string' || !TAB_ID.test(id) || typeof label !== 'string') continue;
    const text = label.trim().slice(0, 60);
    if (!text || tabs.some((t) => t.id === id)) continue;
    tabs.push({ id, label: text });
  }
  const name = typeof m.name === 'string' ? m.name.trim().slice(0, 120) : '';
  const active = typeof m.active === 'string' && tabs.some((t) => t.id === m.active) ? m.active : '';
  return { name, tabs, active, hosted: m.hosted === true };
}

/**
 * the window's answer: it draws the title and the tab strip of `ticker`, and scrolls itself (`top: 'scroll'`), so the page
 * hands it the scroll at its top instead of counting a pull there (ui/FundScroll.tsx), and draws the scrollbars (`bars: 'host'`, app/embed-scroll.ts);
 * `switches: 'host'` only while it also draws the period and view switches of the SEC sections (app/embed-switches.ts), the head word sent again releases them
 */
export const hostHead = (ticker: string, switches = false): { source: 'stocks-host'; ticker: string; head: 'tabs'; top: 'scroll'; bars: 'host'; switches?: 'host' } => ({ source: HOST_SOURCE, ticker: ticker.toUpperCase(), head: 'tabs', top: 'scroll', bars: 'host', ...(switches ? { switches: 'host' as const } : {}) });
/** a click on a head pill: the page jumps to `tab` */
export const hostTab = (ticker: string, tab: string): { source: 'stocks-host'; ticker: string; tab: string } => ({ source: HOST_SOURCE, ticker: ticker.toUpperCase(), tab });
/** the pills the head draws: only once the page said it hides its own strip */
export const headTabs = (t: EmbedTabs | null): EmbedTab[] => (t && t.hosted ? t.tabs : []);
/** the same tabs, so a repeated message draws nothing new */
export const sameTabs = (a: EmbedTabs | null, b: EmbedTabs | null): boolean => JSON.stringify(a) === JSON.stringify(b);
/** the section shown as chosen in the head: the one the page says, else the first, so one is always chosen */
export const activeTab = (t: EmbedTabs | null): string => {
  const tabs = headTabs(t);
  return tabs.some((x) => x.id === t?.active) ? t!.active : tabs[0]?.id ?? '';
};
