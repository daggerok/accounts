/// <reference lib="esnext" />
// The own screens kept in the owner's sheet (tab `fidelity_screens`, shared/screens-tab.ts), on autopilot like the sector P/E
// mirror (sector-pe-sync.ts): a deviation from "the viewer never writes data tabs" (shared/sheets/sync.ts), because no Fidelity
// tab has anything to say about these. Each run puts the list of this browser (`screensOwn`) and the tab together
// (screens-merge.ts) and writes the result to both. What both had after the last run is kept in localStorage
// `accounts-screens-synced`: only a screen of that list can be deleted by its absence. Without the list (a new browser, Reset,
// an imported file, a value of before 2026-12-23 that held only the spreadsheet id) nothing is deleted
import type { SheetsClient } from '../../shared/sheets/client';
import { authFailed } from '../../shared/sheets/gis';
import { SCREENS_TAB, diffScreens, screenCells } from '../../shared/screens-tab';
import { SCREENS_SYNCED_KEY, type OwnScreen } from './screens';
import { knownOf, mergeScreens, ownOf, printOf, rowOf, type Known } from './screens-merge';

export type ScreensResult =
  | { kind: 'done'; added: number; updated: number; removed: number }
  | { kind: 'failed'; error: string; signIn: boolean };

/** the list of this browser: read at the moment of the merge, and given back when the sheet changes it */
export interface ScreensSide {
  current: () => readonly OwnScreen[];
  apply: (own: OwnScreen[], moved: Record<string, string>) => void;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
interface Synced { sheet: string; tab: number; known: Record<string, string> }

function readSynced(storage: Store, sheet: string): Synced | null {
  try {
    const s = JSON.parse(storage.getItem(SCREENS_SYNCED_KEY) ?? 'null') as Partial<Synced> | null;
    return s && s.sheet === sheet && typeof s.tab === 'number' && s.known && typeof s.known === 'object' ? (s as Synced) : null;
  } catch { return null; }
}
function keepSynced(storage: Store, s: Synced): void {
  try { storage.setItem(SCREENS_SYNCED_KEY, JSON.stringify(s)); } catch { /* private window: merged again next time */ }
}

/** one run: read the tab, merge it with this browser's list, then the writes that make the tab say the same */
export async function syncScreens(client: SheetsClient, side: ScreensSide, storage: Store): Promise<ScreensResult> {
  try {
    const sheet = client.spreadsheetId;
    const tab = await client.ensureTab(SCREENS_TAB);
    const { rows, last } = await client.readRowsAt(SCREENS_TAB);
    // from here to the write nothing waits, so a change of the list cannot fall in between
    const synced = readSynced(storage, sheet);
    // a tab made anew has another id: its missing rows were not deleted by anyone
    const known: Known = synced && synced.tab === tab.sheetId ? synced.known : null;
    const stored = new Map<string, OwnScreen>();
    rows.forEach((r) => { const o = ownOf(r.rec); if (o && !stored.has(o.id)) stored.set(o.id, o); });
    const local = side.current();
    const { own, moved } = mergeScreens(Array.from(stored.values()), local, known);
    if (JSON.stringify(own.map(printOf)) !== JSON.stringify(local.map(printOf))) side.apply(own, moved);
    // a row this version cannot read is left alone, unless this browser has the screen
    const ids = new Set(own.map((o) => o.id));
    const diff = diffScreens(rows.filter((r) => stored.has(r.rec.id) || ids.has(r.rec.id)), own.map(rowOf));
    if (diff.updates.length || diff.clears.length || diff.appends.length) {
      // the write may fail: what was taken from the tab is known from now on, the rest stays as it was
      if (known) keepSynced(storage, { sheet, tab: tab.sheetId, known: { ...known, ...knownOf(own.filter((o) => { const s = stored.get(o.id); return !!s && printOf(s) === printOf(o); })) } });
      await client.writeRowEdits(SCREENS_TAB, tab, {
        updates: diff.updates.map((u) => ({ row: u.row, cells: screenCells(u.rec) })),
        clears: diff.clears,
        appendAt: last + 1,
        appends: diff.appends.map(screenCells),
      });
    }
    keepSynced(storage, { sheet, tab: tab.sheetId, known: knownOf(own) });
    return { kind: 'done', added: diff.added, updated: diff.updated, removed: diff.removed };
  } catch (err) {
    return { kind: 'failed', error: err instanceof Error ? err.message : String(err), signIn: authFailed(err) };
  }
}

let running = false;
let again = false;
let lastSig = '';
/** the viewer's trigger (on connect, on a change of the list, on the 10 minute tick): one at a time (a change during a run
 * runs once more after it), never throws; the list is read again at each run so the newest state is written */
export async function autoScreens(client: () => SheetsClient, side: ScreensSide, announce: (r: ScreensResult) => void, storage: Store = localStorage): Promise<void> {
  if (running) { again = true; return; }
  running = true;
  try {
    do {
      again = false;
      const c = client();
      const sigOf = (own: readonly OwnScreen[]): string => `${c.spreadsheetId}:${JSON.stringify(own.map(printOf))}`;
      if (sigOf(side.current()) === lastSig && readSynced(storage, c.spreadsheetId)) continue;
      // the list this run settled on: a change made while it was written differs from it and runs again
      let settled = '';
      const r = await syncScreens(c, {
        current: () => { const own = side.current(); settled = sigOf(own); return own; },
        apply: (own, moved) => { settled = sigOf(own); side.apply(own, moved); },
      }, storage);
      if (r.kind !== 'failed') lastSig = settled;
      announce(r);
    } while (again);
  } catch { /* nothing to say: the next change or tick tries again */ } finally { running = false; }
}
/** tests: forget the run state */
export function resetScreensSync(): void { running = false; again = false; lastSig = ''; }
