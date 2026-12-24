/// <reference lib="esnext" />
import { createElement, memo, useMemo, type ComponentType, type DependencyList, type NamedExoticComponent } from 'react';
import { lang } from '../app/i18n';
import { useStore } from './useStore';

/**
 * React.memo for a component that shows words: it also draws again when the language changes. t() is a plain function, so
 * a bare memo() with unchanged props keeps the words of the language it was first drawn in: the Taxes page (Total Tax
 * Summary), Income, Watchlists and the 401k activity stayed English after 🇷🇺 until a reload (owner 2026-12-22). Use it for
 * every memoised component, never memo() itself: ui/i18n-source.test.ts fails on one. A useMemo that builds
 * words is useMemoWords
 */
export function memoWords<P extends object>(Inner: ComponentType<P>): NamedExoticComponent<P> {
  const Words = memo(function Words(props: P) {
    useStore(lang);
    return createElement(Inner, props);
  });
  Words.displayName = Inner.displayName ?? Inner.name;
  return Words as unknown as NamedExoticComponent<P>;
}

/** useMemo for a value that holds words (column heads, tags, tooltips): it is built again when the language changes */
export function useMemoWords<T>(make: () => T, deps: DependencyList): T {
  const language = useStore(lang);
  return useMemo(make, deps.concat(language));
}
