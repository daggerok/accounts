/// <reference lib="esnext" />
// Fidelity Reports, Watchlist (owner 2026-12-01: "we wouldnt need any files, we should be using our current fidelity
// positions viewer right away for reports input, lets start with Watchlists ... export txt and/or csv watchlist output
// from our fidelity data, so I will be able to import it in my brokerage or tradingview"). The rules of the watchlist of
// fidelity-reports (scio-examples' BuildFidelityAccountsWatchlistScioApp): every held ticker of the shown accounts once,
// the cash core and SGOV left out, the largest market cap first; Funds and Stocks by Fidelity's security type
import type { Account, Position } from '../../shared/model';
import { securityKind, type Kind } from './derive';
import { kindOf } from '../../shared/security-kind';

/** never in a watchlist: the money market core (SPAXX, SPAXX**) and SGOV, as in fidelity-reports; a rule with * is a prefix */
export const WATCHLIST_SKIP = ['SPAXX*', 'SGOV'];
export const skipped = (symbol: string): boolean => WATCHLIST_SKIP.some((r) => (r.endsWith('*') ? symbol.startsWith(r.slice(0, -1)) : symbol === r));

export interface WatchRow { symbol: string; name: string; kind: 'etf' | 'stock' | 'other'; marketCap?: number; marketCapText?: string; accounts: string[] }

/** the watchlist of the shown accounts: a row per ticker with the accounts holding it, the largest market cap first */
export function watchlist(ps: readonly Position[], accounts: readonly Account[], kind: Kind): WatchRow[] {
  const names = new Map(accounts.map((a) => [a.number, a.name]));
  const by = new Map<string, WatchRow>();
  ps.forEach((p) => {
    const symbol = (p.symbol ?? '').trim().replace(/\*+$/, '');
    if (p.kind !== 'position' || !names.has(p.account) || !/^[A-Z0-9.:/-]+$/.test(symbol) || skipped(symbol)) return;
    const k = kindOf(p);
    if ((kind === 'fund' || kind === 'stock') && securityKind(p) !== kind) return;
    const row = by.get(symbol) ?? { symbol, name: p.description ?? '', kind: k, marketCap: p.marketCap, marketCapText: p.marketCapText, accounts: [] };
    const owner = names.get(p.account)!;
    if (!row.accounts.includes(owner)) row.accounts.push(owner);
    by.set(symbol, row);
  });
  return Array.from(by.values()).sort((a, b) => (b.marketCap ?? -1) - (a.marketCap ?? -1) || (a.symbol < b.symbol ? -1 : 1));
}

/**
 * The tickers that need a second spelling in a watchlist (scio-examples' BuildFidelityAccountsWatchlistScioApp and
 * fidelity-reports `TICKER_ALIASES`; owner 2026-12-01: "watch list is not producing anymore BRK.B from NYSE, instead we
 * see BRKB which is from BYMA"): Fidelity writes BRKB, TradingView finds that on BYMA and the NYSE share as BRK.B; a few
 * foreign names need their US exchange. Both spellings go out, as in the earlier apps
 */
export const TICKER_ALIASES: Record<string, readonly string[]> = {
  BRKB: ['BRKB', 'BRK.B'], 'BRK.B': ['BRKB', 'BRK.B'], 'BRK/B': ['BRKB', 'BRK.B'],
  TTE: ['TTE', 'NYSE:TTE'], 'NYSE:TTE': ['TTE', 'NYSE:TTE'],
  BNS: ['BNS', 'NYSE:BNS'], 'NYSE:BNS': ['BNS', 'NYSE:BNS'],
  PTC: ['PTC', 'NASDAQ:PTC'], 'NASDAQ:PTC': ['PTC', 'NASDAQ:PTC'],
  OR: ['OR', 'NYSE:OR'], 'NYSE:OR': ['OR', 'NYSE:OR'],
  MC: ['MC', 'NYSE:MC'], 'NYSE:MC': ['MC', 'NYSE:MC'],
  AMP: ['AMP', 'NYSE:AMP'], 'NYSE:AMP': ['AMP', 'NYSE:AMP'],
};
/** the tickers of an export in the list's order, each with its aliases, every spelling once; a Fidelity class share with
 * a slash is a dot (BRK/B -> BRK.B) */
export function exportTickers(rows: readonly WatchRow[]): string[] {
  const out: string[] = [];
  rows.forEach((r) => (TICKER_ALIASES[r.symbol] ?? [r.symbol.replace('/', '.')]).forEach((t) => { if (!out.includes(t)) out.push(t); }));
  return out;
}

/** one ticker a line: the watchlist text of fidelity-reports, the import of most brokerages */
export const watchlistTxt = (rows: readonly WatchRow[]): string => exportTickers(rows).map((t) => `${t}\n`).join('');
/**
 * TradingView's watchlist import: a section line "###<name>" and the tickers after it, comma separated (its Import list
 * takes a .txt like this). A Fidelity class share with a slash is a dot there (BRK/B -> BRK.B)
 */
export const tradingViewTxt = (title: string, rows: readonly WatchRow[]): string =>
  `###${title.replace(/[,\n#]/g, ' ').trim()}\n${exportTickers(rows).join(',')}\n`;
const cell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
/** the table as CSV with a header: Symbol, Name, Market cap, Type, Accounts (the table's order) */
export function watchlistCsv(rows: readonly WatchRow[]): string {
  const type = { etf: 'ETF', stock: 'Stock', other: 'Other' } as const;
  return ['Symbol,Name,Market cap,Type,Accounts'].concat(rows.map((r) => [r.symbol, r.name, r.marketCap === undefined ? '' : String(r.marketCap), type[r.kind], r.accounts.join('; ')].map(cell).join(','))).join('\n') + '\n';
}
/** the file name: the app, the list's name in lower case with dashes, the day */
export const watchlistFile = (title: string, day: string, ext: 'txt' | 'csv', tradingView = false): string =>
  `accounts-watchlist-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'all'}${tradingView ? '-tradingview' : ''}-${day}.${ext}`;
