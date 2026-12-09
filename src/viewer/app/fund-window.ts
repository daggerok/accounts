/// <reference lib="esnext" />
// The one Fundamentals window of the app (owner 2026-12-09: "whenever we have that ticker seen, its better to be
// clickable", "one window, one owner, as the Guide is"): any ticker on any page asks it to open (`openFundamentals`), the
// host (ui/FundamentalsHost.tsx) in App draws it over the current page. Framework free; the window of the last symbol stays
// drawn while closed (its charts keep their zoom), another symbol lets it go
import type { Position } from '../../shared/model';
import { createStore } from '../../shared/store';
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
}
export const fundWindow = createStore<FundState>({ p: null, open: false, origin: null });

/** open the window of this security, on the charts (owner 2026-12-08: "first what I want to see is our Chart tab"); false when it cannot be charted */
export function openFundamentals(p: Charted, origin: HTMLElement | null): boolean {
  if (!chartable(p)) return false;
  fundWindow.set({ p, open: true, origin });
  setPrefs({ fundamentalsOpen: p.symbol, fundamentalsView: 'chart' });
  return true;
}
export function closeFundamentals(): void {
  fundWindow.set((s) => (s.open ? { ...s, open: false } : s));
  setPrefs({ fundamentalsOpen: '' });
}

// set once the window kept from before a reload opened again
let reopened = false;
/** the window saved open before a reload opens again once the dataset says what the security is (also a symbol no longer held, on the charts only) */
export function reopenFundamentals(map: ReadonlyMap<string, Charted>): void {
  const saved = prefs.get().fundamentalsOpen;
  if (reopened || !saved || map.size === 0) return;
  reopened = true;
  const p = map.get(heldKey(saved)) ?? { symbol: saved };
  if (chartable(p)) fundWindow.set({ p, open: true, origin: null });
}
