/// <reference lib="esnext" />
// The period and view switches of the SEC sections, drawn in the Fundamentals window head before ✕ (owner 2026-12-09: "these
// controls to be located in between of here"). The fundamentals page owns the rules and the saved choice; Stocks passes its
// state on in a `stocks-embed` message (`switches`, Stocks core/ticker embedSwitches), this window draws it only once the page
// said it hides its own row (`hosted`), and sends a click back (`stocks-host`, `set`); nothing is marked before the page says it
import { HOST_SOURCE } from './embed-tabs';

export type FundPeriod = 'Y' | 'Q' | 'TTM';
export type FundView = 'C' | 'T';
export interface SwitchOption<T extends string> { id: T; label: string; short: string; off: string | null }
export interface EmbedSwitches { period: FundPeriod; view: FundView; periods: SwitchOption<FundPeriod>[]; views: SwitchOption<FundView>[]; labels: { period: string; view: string }; hosted: boolean; busy: boolean }

const EMBED_SOURCE = 'stocks-embed';
const PERIODS: readonly FundPeriod[] = ['Y', 'Q', 'TTM'];
const VIEWS: readonly FundView[] = ['C', 'T'];
const cut = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** each id exactly once, in the order of `ids`, cleaned; null for a broken list */
function options<T extends string>(list: unknown, ids: readonly T[], view: boolean): SwitchOption<T>[] | null {
  if (!Array.isArray(list)) return null;
  const out: SwitchOption<T>[] = [];
  for (const id of ids) {
    const found = list.filter((x) => !!x && typeof x === 'object' && (x as { id?: unknown }).id === id);
    if (found.length !== 1) return null;
    const o = found[0] as { label?: unknown; short?: unknown; off?: unknown };
    const label = cut(o.label, 40);
    if (!label) return null;
    out.push({ id, label, short: view ? label : cut(o.short, 40) || label, off: view ? null : cut(o.off, 200) || null });
  }
  if (list.filter((x) => !!x && typeof x === 'object' && ids.includes((x as { id?: unknown }).id as T)).length !== ids.length) return null;
  return out;
}

/**
 * The switches a Stocks embed message says for `ticker`: null for another origin than `allowed`, another kind of message or a
 * broken one; 'none' for `switches: null` (no SEC sections for the company); 'away' for another ticker (a company opened
 * inside the page). The caller also checks that it came from its own frame (event.source). Labels are drawn as React text
 */
export function readEmbedSwitches(data: unknown, origin: string, ticker: string, allowed: string): EmbedSwitches | 'none' | 'away' | null {
  if (origin !== allowed || !data || typeof data !== 'object') return null;
  const m = data as { source?: unknown; ticker?: unknown; switches?: unknown };
  if (m.source !== EMBED_SOURCE || typeof m.ticker !== 'string' || !('switches' in m)) return null;
  if (m.ticker.toUpperCase() !== ticker.toUpperCase()) return 'away';
  if (m.switches === null) return 'none';
  if (!m.switches || typeof m.switches !== 'object') return null;
  const s = m.switches as { period?: unknown; view?: unknown; periods?: unknown; views?: unknown; labels?: unknown; hosted?: unknown; busy?: unknown };
  if (!PERIODS.includes(s.period as FundPeriod) || !VIEWS.includes(s.view as FundView)) return null;
  const periods = options(s.periods, PERIODS, false);
  const views = options(s.views, VIEWS, true);
  if (!periods || !views) return null;
  const labels = s.labels && typeof s.labels === 'object' ? (s.labels as { period?: unknown; view?: unknown }) : {};
  return { period: s.period as FundPeriod, view: s.view as FundView, periods, views, labels: { period: cut(labels.period, 40), view: cut(labels.view, 40) }, hosted: s.hosted === true, busy: s.busy === true };
}

/** a click on an option: the page applies it and answers with its new state */
export const hostSet = (ticker: string, set: { period?: FundPeriod; view?: FundView }): { source: 'stocks-host'; ticker: string; set: { period?: FundPeriod; view?: FundView } } => ({ source: HOST_SOURCE, ticker: ticker.toUpperCase(), set });
/** the same state, so a repeated message draws nothing new */
export const sameSwitches = (a: EmbedSwitches | null, b: EmbedSwitches | null): boolean => JSON.stringify(a) === JSON.stringify(b);
/** the switches the head draws: only once the page said it hides its own row */
export const headSwitches = (s: EmbedSwitches | null): EmbedSwitches | null => (s && s.hosted ? s : null);
