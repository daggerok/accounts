/// <reference lib="esnext" />
// The own screens of this browser and of the sheet put together. Three lists are compared: this browser, the sheet and the
// list of the last sync (`Known`: id -> what the screen was then). A screen goes away only when it was in that last list and one
// side no longer has it, so a screen this browser never saw (saved in another browser) is taken, never deleted. Pure: the I/O
// and the kept list are in screens-sync.ts
import type { ScreenRow } from '../../shared/screens-tab';
import { asOwn, liveTree, type OwnScreen } from './screens';

export const rowOf = (o: OwnScreen): ScreenRow => ({ id: o.id, name: o.name, rules: { tree: liveTree(o.def.tree), sort: o.def.sort }, show: o.def.show.join(',') });

/** an own screen from a row of the tab: a broken one reads as nothing */
export function ownOf(r: ScreenRow): OwnScreen | null {
  const rules = r.rules as { tree?: unknown; filters?: unknown; sort?: unknown };
  const show = (r.show ?? '').split(',').map((k) => k.trim()).filter(Boolean);
  return asOwn([{ id: r.id, name: r.name, def: { tree: rules.tree, filters: rules.filters, sort: rules.sort, show } }])[0] ?? null;
}

/** the screens both sides had after the last sync: id -> print; null when that is not known (never synced, reset, import) */
export type Known = Readonly<Record<string, string>> | null;

/** one text per meaning: read back from its own row first, so a screen of the editor and the same one of the sheet are equal */
export const printOf = (o: OwnScreen): string => JSON.stringify(rowOf(ownOf(rowOf(o)) ?? o));

export interface MergedScreens {
  own: OwnScreen[];
  /** screens of this browser that got a new id, because another browser gave theirs to a different screen: old id -> new id */
  moved: Record<string, string>;
}

const numberOf = (id: string): number => Number(id.replace(/^own-/, '')) || 0;

/** `stored`: the readable rows of the tab, one an id. Changed on both sides: this browser's screen stays */
export function mergeScreens(stored: readonly OwnScreen[], local: readonly OwnScreen[], known: Known): MergedScreens {
  const theirs = new Map(stored.map((o) => [o.id, o] as const));
  const before = (id: string): string | undefined => (known && Object.hasOwn(known, id) ? known[id] : undefined);
  let last = Math.max(0, ...stored.concat(local).map((o) => numberOf(o.id)), ...Object.keys(known ?? {}).map(numberOf));
  const own: OwnScreen[] = [];
  const moved: Record<string, string> = {};
  const settled = new Set<string>();
  local.forEach((o) => {
    const their = theirs.get(o.id);
    const was = before(o.id);
    const same = was === printOf(o); // not touched here since the last sync
    if (!their) { if (!same) own.push(o); return; } // untouched here and gone there: deleted in another browser
    // the same id for two different screens: both stay, ours under a new id. With no last list the name tells a screen
    // of this browser from another one
    if (was === undefined && printOf(their) !== printOf(o) && (known || their.name !== o.name)) {
      last += 1;
      moved[o.id] = `own-${last}`;
      own.push({ ...o, id: `own-${last}` });
      return;
    }
    settled.add(o.id);
    own.push(same ? their : o);
  });
  stored.forEach((o) => { if (!settled.has(o.id) && (moved[o.id] || before(o.id) === undefined)) own.push(o); });
  return { own, moved };
}

export const knownOf = (own: readonly OwnScreen[]): Record<string, string> => Object.fromEntries(own.map((o) => [o.id, printOf(o)]));
