/// <reference lib="esnext" />
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { CHUNK_RELOAD_KEY, shouldReload } from '../app/chunk-reload';

/**
 * A page loaded on demand (review PERF1): `load` imports its module and picks the component, React.lazy draws it under a
 * Suspense. A failed load after a deploy reloads the page once (app/chunk-reload.ts); otherwise the error goes on to the
 * error screen
 */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>): LazyExoticComponent<ComponentType<P>> {
  return lazy(() => load().then((c) => ({ default: c }), (e: unknown) => {
    let last: number | null = null;
    try { const v = sessionStorage.getItem(CHUNK_RELOAD_KEY); last = v === null ? null : Number(v); } catch { /* blocked storage */ }
    const now = Date.now();
    if (shouldReload(last, now)) {
      try { sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now)); } catch { /* blocked storage */ }
      location.reload();
      return new Promise<{ default: ComponentType<P> }>(() => undefined); // the page goes away
    }
    throw e;
  }));
}
