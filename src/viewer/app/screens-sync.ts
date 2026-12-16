/// <reference lib="esnext" />
// The own screens kept in the owner's sheet (tab `fidelity_screens`, shared/screens-tab.ts), on autopilot like the sector P/E
// mirror (sector-pe-sync.ts): a deviation from "the viewer never writes data tabs" (shared/sheets/sync.ts), because no Fidelity
// tab has anything to say about these. The browser stays the master (`screensOwn`): once this browser has synced a sheet, every
// change of the list is written there. A browser that never synced this sheet and has no own screens takes them from it, so a
// new browser or a cleared one gets them back. The "synced" mark is kept per spreadsheet in localStorage `accounts-screens-synced`
import type { SheetsClient } from '../../shared/sheets/client';
import { authFailed } from '../../shared/sheets/gis';
import { SCREENS_TAB, diffScreens, screenCells, type ScreenRow } from '../../shared/screens-tab';
import { asOwn, liveTree, type OwnScreen } from './screens';

export const SCREENS_SYNCED_KEY = 'accounts-screens-synced';

export type ScreensResult =
  | { kind: 'loaded'; own: OwnScreen[] }
  | { kind: 'done'; added: number; updated: number; removed: number }
  | { kind: 'failed'; error: string; signIn: boolean };

export const rowOf = (o: OwnScreen): ScreenRow => ({ id: o.id, name: o.name, rules: { tree: liveTree(o.def.tree), sort: o.def.sort }, show: o.def.show.join(',') });

/** an own screen from a row of the tab: a broken one reads as nothing */
export function ownOf(r: ScreenRow): OwnScreen | null {
  const rules = r.rules as { tree?: unknown; filters?: unknown; sort?: unknown };
  const show = (r.show ?? '').split(',').map((k) => k.trim()).filter(Boolean);
  return asOwn([{ id: r.id, name: r.name, def: { tree: rules.tree, filters: rules.filters, sort: rules.sort, show } }])[0] ?? null;
}

const synced = (storage: Pick<Storage, 'getItem'>, sheet: string): boolean => {
  try { return storage.getItem(SCREENS_SYNCED_KEY) === sheet; } catch { return false; }
};

/** one run: the tab's rows, then either the screens of a sheet this browser never synced (when it has none), or the writes that
 * make the tab say what the browser has */
export async function syncScreens(client: SheetsClient, own: readonly OwnScreen[], storage: Pick<Storage, 'getItem' | 'setItem'>): Promise<ScreensResult> {
  try {
    const tab = await client.ensureTab(SCREENS_TAB);
    const { rows, last } = await client.readRowsAt(SCREENS_TAB);
    if (!own.length && rows.length && !synced(storage, client.spreadsheetId)) {
      const loaded = rows.map((s) => ownOf(s.rec)).filter((o): o is OwnScreen => !!o);
      try { storage.setItem(SCREENS_SYNCED_KEY, client.spreadsheetId); } catch { /* private window: asked again next time */ }
      return { kind: 'loaded', own: loaded };
    }
    const diff = diffScreens(rows, own.map(rowOf));
    if (diff.updates.length || diff.clears.length || diff.appends.length) {
      await client.writeRowEdits(SCREENS_TAB, tab, {
        updates: diff.updates.map((u) => ({ row: u.row, cells: screenCells(u.rec) })),
        clears: diff.clears,
        appendAt: last + 1,
        appends: diff.appends.map(screenCells),
      });
    }
    try { storage.setItem(SCREENS_SYNCED_KEY, client.spreadsheetId); } catch { /* private window: asked again next time */ }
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
export async function autoScreens(client: () => SheetsClient, current: () => readonly OwnScreen[], apply: (own: OwnScreen[]) => void, announce: (r: ScreensResult) => void, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Promise<void> {
  if (running) { again = true; return; }
  running = true;
  try {
    do {
      again = false;
      const c = client();
      const own = current();
      const sig = `${c.spreadsheetId}:${JSON.stringify(own.map(rowOf))}`;
      if (sig === lastSig && synced(storage, c.spreadsheetId)) continue;
      const r = await syncScreens(c, own, storage);
      if (r.kind === 'loaded') apply(r.own);
      if (r.kind !== 'failed') lastSig = r.kind === 'loaded' ? `${c.spreadsheetId}:${JSON.stringify(r.own.map(rowOf))}` : sig;
      announce(r);
    } while (again);
  } catch { /* nothing to say: the next change or tick tries again */ } finally { running = false; }
}
/** tests: forget the run state */
export function resetScreensSync(): void { running = false; again = false; lastSig = ''; }
