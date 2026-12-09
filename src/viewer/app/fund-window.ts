/// <reference lib="esnext" />
// The one Fundamentals window of the app (owner 2026-12-09: "whenever we have that ticker seen, its better to be
// clickable", "one window, one owner, as the Guide is"): any ticker on any page asks it to open (`openFundamentals`), the
// host (ui/FundamentalsHost.tsx) in App draws it over the current page. Framework free; the window of the last symbol stays
// drawn while closed (its charts keep their zoom), another symbol lets it go
import type { Position } from '../../shared/model';
import { createStore } from '../../shared/store';
import { stocksTicker } from '../../shared/ticker-forms';
import { chartable } from './fundamentals';
import { prefs, setPrefs } from './prefs';

/** what the window needs of a security: its ticker, and its type tells whether a Stocks ticker page exists (a stock) */
export type Charted = Pick<Position, 'symbol'> & Partial<Pick<Position, 'kind' | 'securityType' | 'securitySubType' | 'description'>>;

/** the held securities by ticker, put on by App from the dataset: a ticker shown on a page that has no Position of its own finds its type here */
export const held = createStore<ReadonlyMap<string, Charted>>(new Map());
/** the key of a ticker in `held`: Fidelity writes the cash core fund with trailing stars (SPAXX**), a payment line of it without */
export const heldKey = (symbol: string): string => symbol.trim().replace(/\*+$/, '');
/** the rows of the dataset by ticker: a security row wins over a cash row of the same ticker, which is kept so a payment of the money market fund on Activity is no chart link; pending lines have no ticker */
export function heldBySymbol(positions: readonly Position[]): Map<string, Charted> {
  const m = new Map<string, Charted>();
  positions.forEach((p) => {
    if (!p.symbol || p.kind === 'pending') return;
    const key = heldKey(p.symbol);
    const old = m.get(key);
    if (!old || (old.kind !== 'position' && p.kind === 'position')) m.set(key, p);
  });
  return m;
}

export interface FundState {
  /** the symbol of the window drawn now or last, null before the first open */
  p: Charted | null;
  open: boolean;
  /** what the window grows out of, null for a reopen after a reload */
  origin: HTMLElement | null;
  /** which window this is: a symbol opened from outside starts a new one, a ticker followed inside the frame keeps it (the frame is not reloaded) */
  key?: number;
  /** the company name the Stocks page said for the followed ticker ('' none) */
  name?: string;
}
export const fundWindow = createStore<FundState>({ p: null, open: false, origin: null });
let windows = 0;

/** open the window of this security, on the charts (owner 2026-12-08: "first what I want to see is our Chart tab"); false when it cannot be charted */
export function openFundamentals(p: Charted, origin: HTMLElement | null): boolean {
  if (!chartable(p)) return false;
  const now = fundWindow.get();
  // the same symbol again keeps its window (its charts keep their zoom), another one lets it go
  const same = !!now.p && now.p.symbol === p.symbol && now.key !== undefined;
  fundWindow.set({ p, open: true, origin, key: same ? now.key : ++windows, name: same ? now.name : '' });
  setPrefs({ fundamentalsOpen: p.symbol, fundamentalsStock: false, fundamentalsView: 'chart' });
  return true;
}

/**
 * The Stocks page in the window opened another company (a peer, a similar one, the search, back): the same window shows
 * it (owner 2026-12-09: "in the same modal it should open new ticker if I click on new ticker"). The head, its link and
 * the Chart view follow; the frame is not reloaded, it already shows it. A ticker from Stocks is a stock, held or not.
 * Nothing when no window is open or the ticker is the one shown (its name is taken)
 */
export function followFundamentals(ticker: string, name: string): void {
  const now = fundWindow.get();
  if (!now.p || !now.open) return;
  if (stocksTicker(now.p.symbol) === ticker) {
    if (name && name !== now.name) fundWindow.set({ ...now, name });
    return;
  }
  const mine = held.get().get(ticker) ?? held.get().get(heldKey(ticker.replace(/-/g, '/')));
  const p: Charted = { symbol: ticker, securityType: 'Equity', ...(mine?.description ? { description: mine.description } : {}) };
  if (!chartable(p)) return;
  fundWindow.set({ ...now, p, name });
  setPrefs({ fundamentalsOpen: ticker, fundamentalsStock: true });
}
export function closeFundamentals(): void {
  fundWindow.set((s) => (s.open ? { ...s, open: false } : s));
  setPrefs({ fundamentalsOpen: '' });
}

/** the security of a window saved open: the held one, else (a ticker followed inside the Stocks page is a stock, held or not) a stock with its page, else the symbol alone, on the charts only */
export function savedWindow(map: ReadonlyMap<string, Charted>, saved: string, stock: boolean): Charted {
  return map.get(heldKey(saved)) ?? (stock ? { symbol: saved, securityType: 'Equity' } : { symbol: saved });
}

// set once the window kept from before a reload opened again
let reopened = false;
/** the window saved open before a reload opens again once the dataset says what the security is (also a symbol no longer held, on the charts only) */
export function reopenFundamentals(map: ReadonlyMap<string, Charted>): void {
  const saved = prefs.get().fundamentalsOpen;
  if (reopened || !saved || map.size === 0) return;
  reopened = true;
  const p = savedWindow(map, saved, prefs.get().fundamentalsStock);
  if (chartable(p)) fundWindow.set({ p, open: true, origin: null, key: ++windows });
}
