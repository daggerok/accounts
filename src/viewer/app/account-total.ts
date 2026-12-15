/// <reference lib="esnext" />
// Where the totals of Positions go (owner 2026-12-15): by default the total of an account sits in its header row, on
// the right of the account's name, in the columns of the table; with the setting "Account total at the bottom of each
// account" (prefs.totalAtBottom) it is the old "Account total" row under the account's lines. The grand total stays at
// the bottom, over several accounts. While a filter is on no total describes the account, so none is drawn here

export interface TotalPlaces {
  /** the account's total in its header row */
  header: boolean;
  /** the "Account total" row under the account's lines */
  bottom: boolean;
  /** the grand total row: at the very bottom (default), at the top under the column header, or none (one account, a filter) */
  grand: 'top' | 'bottom' | null;
}

export type GrandPosition = 'bottom' | 'top';

export function totalPlaces(atBottom: boolean, accounts: number, filtered: boolean, grand: GrandPosition = 'bottom'): TotalPlaces {
  if (filtered) return { header: false, bottom: false, grand: null };
  return { header: !atBottom, bottom: atBottom, grand: accounts > 1 ? grand : null };
}
// The grand total over several accounts sits at the bottom by default or, with prefs.grandTotal = 'top', right under the
// column header, above the first account
