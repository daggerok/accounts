/// <reference lib="esnext" />
import type { Prefs } from './prefs';

// The ready screens of the 🔍 panel (owner 2026-12-14): each one is a view of the Positions table, a set of filters, a
// sort and the columns it needs, applied in one press. The rules live here, the panel only draws the buttons

/** the keys of Positions a screen sets */
export type ScreenView = Pick<Prefs, 'tab' | 'search' | 'filters' | 'sort' | 'hidden'>;

/** the columns a screen needs shown: they leave the hidden list, every other hidden column stays hidden */
const shown = (hidden: readonly string[], keys: readonly string[]): string[] => hidden.filter((k) => keys.indexOf(k) < 0);

/**
 * DRIPs (owner 2026-12-14: "all shares with dividends >0 and DRIP $ >0 sort by DRIP $ asc, columns DRIP $ and DRIP must be
 * show"): the securities that pay a dividend and have DRIP money, the smallest DRIP $ first, with the DRIP and DRIP $
 * columns and the Dividend column it filters by turned on. It replaces the filters and the search of Positions (a screen is the whole view), the other columns stay as they are
 */
export function dripsScreen(hidden: readonly string[]): ScreenView {
  return {
    tab: 'positions',
    search: '',
    filters: { dividendAmount: '>0', dripUsd: '>0' },
    sort: { key: 'dripUsd', dir: 1 },
    hidden: shown(hidden, DRIPS_COLUMNS),
  };
}

const sameFilters = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const ka = Object.keys(a).sort();
  return ka.join('\n') === Object.keys(b).sort().join('\n') && ka.every((k) => a[k] === b[k]);
};

/** the view of Positions is the screen as it was applied: the same page, search, filters and sort, and its columns shown
 * (another hidden column changes nothing); a change by hand turns it off, so the panel can offer Save as and Reset */
export function screenApplied(screen: ScreenView, now: ScreenView, columns: readonly string[]): boolean {
  return now.tab === screen.tab && now.search === screen.search && sameFilters(now.filters, screen.filters)
    && now.sort.key === screen.sort.key && now.sort.dir === screen.sort.dir && columns.every((k) => now.hidden.indexOf(k) < 0);
}

/** the columns the DRIPs screen turns on in the column config (owner 2026-12-14: a filter that needs columns enables them): the
 * two it asks for and the one it filters by, so no filter works on a column the owner cannot see */
export const DRIPS_COLUMNS: readonly string[] = ['dividendAmount', 'dripUsd', 'drip'];

/** the direction of a sort in words for the details of a screen */
export const sortWord = (dir: 1 | -1): string => (dir === 1 ? '↑' : '↓');
