/// <reference lib="esnext" />
// The address of an opened category (owner 2026-12-22: #categories/information-technology). Pure, but for the two
// words of this visit that app/route.ts and ui/Categories.tsx hand to each other
import type { Position } from '../../shared/model';
import { createStore } from '../../shared/store';
import { CUTS, categories, slugOf, type Cut } from './categories';

/** the word of a category in the address; `Other` is in both cuts with other securities, so the type cut's own is type-other (Cash is the same money in both) */
export const categorySlug = (cut: Cut, name: string): string => (cut === 'type' && name === 'Other' ? 'type-other' : slugOf(name));

/** the category a word names, the chosen cut first; null for a word neither cut has. `namesOf`: the categories of a cut when they are not the ones of the positions (X-ray) */
export function findCategory(ps: readonly Position[], slug: string, chosen: Cut, namesOf: (cut: Cut) => readonly string[] = (cut) => categories(ps, cut).map((r) => r.name)): { cut: Cut; name: string } | null {
  for (const cut of [chosen, ...CUTS.filter((c) => c !== chosen)]) {
    const name = namesOf(cut).find((n) => categorySlug(cut, n) === slug);
    if (name !== undefined) return { cut, name };
  }
  return null;
}

/** the word of an address, until the Categories page has its positions and opened it (or found nobody by it) */
export const askedCategory = createStore<string | null>(null);
/** the word of the category the page shows opened now; undefined for the list */
export const shownCategory = createStore<string | undefined>(undefined);
