/// <reference lib="esnext" />
// The Stocks sector P/E history mirrored into the owner's sheet, on autopilot (plan stocks-sector-pe-plan step 3, owner
// 2026-12-07: "my app should work on autopilot mode"). The feed https://daggerok.github.io/Stocks/api/stocks/sectors.json is on the
// same origin as this viewer (CSP connect-src 'self'); the whole document is upserted into the tab `stocks_sector_pe`
// (shared/sector-pe.ts says which rows), so a gap heals itself on the next run. A deviation from "the viewer never writes data
// tabs" (shared/sheets/sync.ts), asked for by the owner: this tab has no Fidelity tab to write it
// Throttle: at most one run at a time, the feed is asked at most every 5 minutes, and the sheet is touched at most once per new
// document (its `generatedAt`, else a print of its rows): the print is kept per spreadsheet in localStorage
// `accounts-sector-pe-seen`, so a reload or a 10 minute tick of an unchanged feed makes one GET and no Sheets call
import type { SheetsClient } from '../../shared/sheets/client';
import { authFailed } from '../../shared/sheets/gis';
import { nyDay } from '../../shared/dates';
import { SECTOR_PE_TAB, cellsOf, diffRows, docAsOf, docStamp, isStaleFeed, rowsOfDoc } from '../../shared/sector-pe';
import { STOCKS_URL } from './fundamentals';

export const SECTORS_URL = `${STOCKS_URL}api/stocks/sectors.json`;
export const SECTOR_PE_SEEN_KEY = 'accounts-sector-pe-seen';
export const FEED_GAP_MS = 5 * 60_000;
const TIMEOUT_MS = 15000;

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
// `stale`: the feed's date when the Stocks app stopped updating it (shared/sector-pe.ts isStaleFeed, FUND2); the rows are
// still mirrored, the notice says the feed stopped
export type SectorPeResult =
  | { kind: 'unavailable' }
  | { kind: 'skipped'; stale?: string }
  | { kind: 'unreadable'; problem: 'json' | 'shape' }
  | { kind: 'done'; added: number; updated: number; unchanged: number; total: number; stale?: string }
  | { kind: 'failed'; error: string; signIn: boolean };

type Seen = { sheet: string; stamp: string };
const readSeen = (storage: Pick<Storage, 'getItem'>): Seen | null => {
  try {
    const s = JSON.parse(storage.getItem(SECTOR_PE_SEEN_KEY) ?? 'null') as Seen | null;
    return s && typeof s.sheet === 'string' && typeof s.stamp === 'string' ? s : null;
  } catch { return null; }
};

/** one run: the feed, then (when its document is new to this sheet) one values read and batched writes; `today`: New York */
export async function syncSectorPe(client: SheetsClient, fetcher: Fetcher, storage: Pick<Storage, 'getItem' | 'setItem'>, today: string = nyDay(new Date())): Promise<SectorPeResult> {
  // a feed that is not there yet (404), unreachable or slow reads as nothing, quietly
  let json: unknown;
  try {
    const res = await fetcher(SECTORS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { kind: 'unavailable' };
    try { json = await res.json(); } catch { return { kind: 'unreadable', problem: 'json' }; }
  } catch { return { kind: 'unavailable' }; }
  // a feed that is there but cannot be read is told (autopilot: never silent forever); only a missing one is quiet
  const rows = rowsOfDoc(json);
  if (!rows || !rows.length) return { kind: 'unreadable', problem: 'shape' };
  const stamp = docStamp(json, rows);
  const asOf = docAsOf(json, rows);
  const stale = isStaleFeed(asOf, today) ? { stale: asOf } : {};
  const seen = readSeen(storage);
  if (seen && seen.sheet === client.spreadsheetId && seen.stamp === stamp) return { kind: 'skipped', ...stale };
  try {
    const tab = await client.ensureTab(SECTOR_PE_TAB);
    const { rows: stored, last } = await client.readRowsAt(SECTOR_PE_TAB);
    const diff = diffRows(stored, rows);
    if (diff.updates.length || diff.clears.length || diff.appends.length) {
      await client.writeRowEdits(SECTOR_PE_TAB, tab, {
        updates: diff.updates.map((u) => ({ row: u.row, cells: cellsOf(u.rec) })),
        clears: diff.clears,
        appendAt: last + 1,
        appends: diff.appends.map(cellsOf),
      });
    }
    try { storage.setItem(SECTOR_PE_SEEN_KEY, JSON.stringify({ sheet: client.spreadsheetId, stamp })); } catch { /* private window: asked again next time */ }
    return { kind: 'done', added: diff.added, updated: diff.updated, unchanged: diff.unchanged, total: stored.length + diff.appends.length, ...stale };
  } catch (err) {
    return { kind: 'failed', error: err instanceof Error ? err.message : String(err), signIn: authFailed(err) };
  }
}

let running = false;
let lastTry = 0;
/** the viewer's trigger (on connect, on the 10 minute tick, on a return to the tab): throttled, one at a time, never throws */
export async function autoSectorPe(client: () => SheetsClient, announce: (r: SectorPeResult) => void, now: number = Date.now(), fetcher: Fetcher = (i, o) => fetch(i, o)): Promise<void> {
  if (running || now - lastTry < FEED_GAP_MS) return;
  running = true;
  lastTry = now;
  try {
    announce(await syncSectorPe(client(), fetcher, localStorage));
  } catch { /* nothing to say: the next tick tries again */ } finally { running = false; }
}
/** tests: forget the throttle */
export function resetSectorPeThrottle(): void { running = false; lastTry = 0; }
