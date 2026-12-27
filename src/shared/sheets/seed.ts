/// <reference lib="esnext" />
// A script store that never wrote this spreadsheet (a reinstall, another browser, Full reset) first takes back from the
// sheet what it does not have (review 2026-12-23, A-2): most tabs are written whole from the store, so its first write
// would drop the accounts Fidelity no longer lists, the rows older than its first read and the closed positions of the
// years no longer read. The store always wins: only what it lacks is added. The daily balances are merged by their own
// write (sync.ts pushSummary); the betas and the price ranges are of held symbols only and are read again every day
import { mergeDatasets, type Dataset } from '../model';
import { rowKey, type TxnStore } from '../transactions';
import { addDays } from '../dates';
import type { ClosesStore } from '../closes';
import type { DividendStore } from '../dividend-history';
import { positionPrint, positionKey, realizedFromRows, type RealizedAccount, type RealizedStore } from '../realized';
import type { TaxSummary } from '../tax-summary';
import type { SheetsClient } from './client';
import { closesFromRows, datasetFromTabs, dividendsFromRows, readSets, txnsFromRows, type DataSet, type SetData } from './sync';

/** the sets whose tabs may hold rows that cannot be read from Fidelity again */
const SEEDED: readonly DataSet[] = ['summary', 'positions', 'performance', 'taxes', 'transactions', 'closes', 'realized', 'payouts'];
/** the sets to read back before a write: never written to this spreadsheet by this store (no print of theirs is kept) */
export const setsToSeed = (sets: readonly DataSet[], prints: Partial<Record<DataSet, string>>): DataSet[] => SEEDED.filter((s) => sets.includes(s) && !prints[s]);

/** a store as the sheet holds it, null when its tabs are empty or not there */
type SheetStores = Pick<SetData, 'ds' | 'store' | 'closes' | 'realized' | 'payouts'>;

/** the sheet's copy of these sets. A missing tab is empty, any other failed read throws: then nothing may be written */
export async function readStores(client: Pick<SheetsClient, 'readMany'>, sets: readonly DataSet[]): Promise<SheetStores> {
  const tabs = await readSets(client, sets);
  // no history: with days in the store the next read of the daily values would ask for one month and not for three years
  const ds = datasetFromTabs(null, { ...tabs, days: undefined });
  const symbols = closesFromRows(tabs.closes ?? []);
  const payouts = dividendsFromRows(tabs.payouts ?? []);
  const realized = realizedFromRows(tabs.realizedPositions ?? [], tabs.realizedLots ?? [], '');
  return {
    // no read times of the daily jobs: they are due at once
    ds: ds && { ...ds, performanceAt: undefined, taxSummaryAt: undefined },
    store: txnsFromRows(tabs.txns ?? [], tabs.synced ?? []),
    closes: Object.keys(symbols).length ? { version: 1, at: '', symbols, asked: {} } : null,
    realized: Object.keys(realized.years).length ? realized : null,
    // no read days: every ticker is due again
    payouts: Object.keys(payouts).length ? { version: 1, at: '', symbols: payouts, read: {}, tried: {} } : null,
  };
}

/** the tax years and accounts the summary lacks, from an older copy */
export function seedTaxes(mine: TaxSummary | undefined, old: TaxSummary | undefined): TaxSummary | undefined {
  if (!mine || !old) return mine ?? old;
  const years = { ...old.years };
  Object.keys(mine.years).forEach((y) => { years[y] = { ...(old.years[y] ?? {}), ...mine.years[y]! }; });
  return { years };
}

/**
 * The accounts, positions, results and tax years the dataset lacks; an emptied account goes by the rule of every read. No
 * dataset yet stays none: with nothing read there is nothing to write, the sheet is asked again after the first read
 */
export function seedDataset(mine: Dataset | null, old: Dataset | null): Dataset | null {
  if (!mine || !old) return mine;
  const ds = mergeDatasets(old, mine);
  const performance = mine.performance && old.performance ? { ...mine.performance, accounts: { ...old.performance.accounts, ...mine.performance.accounts } } : ds.performance;
  return { ...ds, performance, taxSummary: seedTaxes(mine.taxSummary, old.taxSummary) };
}

// a fresh read may bring a few rows dated days before its first day (transactions.ts replaceWindow), so the first days the
// store holds are compared row by row
const EDGE_DAYS = 10;
/**
 * The transactions the store lacks: every row of an account it holds no rows of, with how far that account was read, and
 * the rows older than the first day it holds of the others
 */
export function seedTxns(mine: TxnStore | null, old: TxnStore | null): TxnStore | null {
  if (!mine || !old) return mine ?? old;
  const first = new Map<string, string>();
  mine.rows.forEach((r) => { const f = first.get(r.account); if (f === undefined || r.date < f) first.set(r.account, r.date); });
  const edge = new Map(Array.from(first).map(([account, day]) => [account, addDays(day, EDGE_DAYS)] as const));
  const have = new Set(mine.rows.filter((r) => r.date < edge.get(r.account)!).map(rowKey));
  const added = old.rows.filter((r) => {
    const f = first.get(r.account);
    if (f === undefined || r.date < f) return true;
    return r.date < edge.get(r.account)! && !/PENDING/i.test(r.desc) && !have.has(rowKey(r));
  });
  const synced = { ...mine.synced };
  Object.keys(old.synced).forEach((n) => { if (!synced[n] && !first.has(n)) synced[n] = old.synced[n]!; });
  if (!added.length && Object.keys(synced).length === Object.keys(mine.synced).length) return mine;
  const rows = added.concat(mine.rows).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.account < b.account ? -1 : a.account > b.account ? 1 : 0));
  return { ...mine, synced, rows };
}

/** the daily closes of the tickers the store lacks (a delisted one has no price history to read) */
export function seedCloses(mine: ClosesStore | null, old: ClosesStore | null): ClosesStore | null {
  if (!mine || !old) return mine ?? old;
  return { ...mine, symbols: { ...old.symbols, ...mine.symbols } };
}

/** the dividends of the tickers the store lacks */
export function seedDividends(mine: DividendStore | null, old: DividendStore | null): DividendStore | null {
  if (!mine || !old) return mine ?? old;
  return { ...mine, symbols: { ...old.symbols, ...mine.symbols } };
}

/** the closed positions of the years and accounts the store lacks, and the lots of the same positions not read yet */
export function seedRealized(mine: RealizedStore | null, old: RealizedStore | null): RealizedStore | null {
  if (!mine || !old) return mine ?? old;
  const withLots = (a: RealizedAccount, was: RealizedAccount | undefined): RealizedAccount => (!was ? a : {
    ...a,
    positions: a.positions.map((p) => {
      if (p.lots) return p;
      const o = was.positions.find((x) => positionKey(x) === positionKey(p) && positionPrint(x) === positionPrint(p));
      return o?.lots ? { ...p, lots: o.lots, lotsPrint: positionPrint(p) } : p;
    }),
  });
  const years = { ...old.years };
  Object.keys(mine.years).forEach((y) => {
    const accounts = { ...(old.years[y] ?? {}) };
    Object.keys(mine.years[y]!).forEach((n) => { accounts[n] = withLots(mine.years[y]![n]!, accounts[n]); });
    years[y] = accounts;
  });
  return { ...mine, years };
}

/** what the script holds with the sheet's copy put under it */
export const seedStores = (mine: SetData, old: SheetStores): SetData => ({
  ...mine,
  ds: seedDataset(mine.ds, old.ds),
  store: seedTxns(mine.store, old.store),
  closes: seedCloses(mine.closes ?? null, old.closes ?? null),
  realized: seedRealized(mine.realized ?? null, old.realized ?? null),
  payouts: seedDividends(mine.payouts ?? null, old.payouts ?? null),
});

/**
 * The store to keep after a long read that started from `before`: when the stored copy (`now`) was filled from the sheet
 * meanwhile, what the read did not know is put under its result, else the filled rows would be gone again
 */
export const afterRead = <T>(result: T, before: T | null, now: T | null, seed: (mine: T | null, old: T | null) => T | null): T => (now === before ? result : seed(result, now) ?? result);
