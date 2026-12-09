/// <reference lib="esnext" />
import { useRef, useSyncExternalStore } from 'react';
import type { Store } from '../../shared/store';
import { prefs, type Prefs } from '../app/prefs';

/** the whole value of a store: the component draws again on every change of it */
export const useStore = <T,>(s: Store<T>): T => useSyncExternalStore(s.subscribe, s.get, s.get);

// The prefs store holds every saved choice of every page (app/prefs.ts), and a pill click or a filter keystroke changes
// it; a component that read it whole drew again on each of them (review RE2, 2026-12-08). These read only what the
// component uses: it draws again only when one of those fields changes. Safe because setPrefs spreads the old value,
// so a field nobody touched keeps its identity

/** one field of a store */
export function useStoreField<T extends object, K extends keyof T>(s: Store<T>, key: K): T[K] {
  const get = () => s.get()[key];
  return useSyncExternalStore(s.subscribe, get, get);
}

/** several fields of a store as one object, the same object while none of them changed */
export function useStorePick<T extends object, K extends keyof T>(s: Store<T>, keys: readonly K[]): Pick<T, K> {
  const last = useRef<Pick<T, K> | null>(null);
  const get = (): Pick<T, K> => {
    const v = s.get();
    const prev = last.current;
    if (prev && keys.every((k) => Object.is(prev[k], v[k]))) return prev;
    const next = {} as Pick<T, K>;
    keys.forEach((k) => { next[k] = v[k]; });
    last.current = next;
    return next;
  };
  return useSyncExternalStore(s.subscribe, get, get);
}

/** one saved choice */
export const usePref = <K extends keyof Prefs>(key: K): Prefs[K] => useStoreField(prefs, key);

/** several saved choices, e.g. `const pr = usePrefs('report', 'reportOf')`, then `pr.report` */
export const usePrefs = <K extends keyof Prefs>(...keys: K[]): Pick<Prefs, K> => useStorePick(prefs, keys);
