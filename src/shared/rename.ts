/// <reference lib="esnext" />
// The app was named after Fidelity alone until 0.1.43 and is "accounts" since (owner 2026-11-29: other sources, the
// ADP 401k, join it). Everything it had stored under the earlier name is moved to the new one once, so a browser that
// used the earlier pages keeps its settings, its Google sign-in and the script's data. Framework-free: the viewer moves
// its localStorage, the userscript its Tampermonkey values. The only place the earlier name is still written (the
// script's Tampermonkey identity in userscript/header.ts aside)
export const EARLIER_NAME = 'fidelity-accounts';
export const NAME = 'accounts';

/** a key of the earlier name -> the same key under the new name; any other key as it is */
export const renamedKey = (key: string): string => (key.indexOf(EARLIER_NAME) === 0 ? NAME + key.slice(EARLIER_NAME.length) : key);
/** the earlier spelling of a key of ours, or null when it is not ours */
export const earlierKey = (key: string): string | null => (key.indexOf(NAME) === 0 ? EARLIER_NAME + key.slice(NAME.length) : null);

/**
 * Moves every localStorage value kept under the earlier name: a value already there under the new name wins (the new
 * pages were used since), the earlier key is removed either way. Returns how many were moved
 */
export function migrateStorage(storage: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>): number {
  const old: string[] = [];
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.indexOf(EARLIER_NAME) === 0) old.push(k); }
  let moved = 0;
  old.forEach((k) => {
    const v = storage.getItem(k);
    const to = renamedKey(k);
    if (v !== null && storage.getItem(to) === null) { storage.setItem(to, v); moved += 1; }
    storage.removeItem(k);
  });
  return moved;
}

/**
 * The same for a key and value store read one key at a time (Tampermonkey: there is no list of keys without another
 * grant, so the script names its keys). `get` answers undefined for a key that is not there
 */
export function migrateValues(keys: readonly string[], store: { get: (key: string) => unknown; set: (key: string, value: unknown) => void; remove: (key: string) => void }): number {
  let moved = 0;
  keys.forEach((k) => {
    const from = earlierKey(k);
    if (!from) return;
    const v = store.get(from);
    if (v === undefined) return;
    if (store.get(k) === undefined) { store.set(k, v); moved += 1; }
    store.remove(from);
  });
  return moved;
}
