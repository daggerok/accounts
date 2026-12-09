/// <reference lib="esnext" />
import { useEffect, useState } from 'react';

// The widths in pixels of every child of a box, followed on every resize and every added or removed child; empty until drawn.
// For invisible copies of a row in its several looks (words, letters), to pick the widest look that still fits (app/head-fit.ts);
// a copy that arrives later (the period and view switches, once the page says them) is measured as soon as it is there. A
// callback ref, so a box inside a window opened later is measured as soon as it is there; clientWidth, so an opening zoom's scale
// does not change the numbers
export function useWidths<T extends HTMLElement>(): [(el: T | null) => void, number[]] {
  const [box, setBox] = useState<T | null>(null);
  const [widths, setWidths] = useState<number[]>([]);
  useEffect(() => {
    if (!box) return undefined;
    let kids: HTMLElement[] = [];
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    const measure = (): void => {
      const next = kids.map((k) => k.clientWidth);
      setWidths((was) => (was.length === next.length && was.every((w, i) => w === next[i]) ? was : next));
    };
    const collect = (): void => {
      seen?.disconnect();
      kids = Array.from(box.children) as HTMLElement[];
      kids.forEach((k) => seen?.observe(k));
      measure();
    };
    collect();
    const added = typeof MutationObserver === 'undefined' ? null : new MutationObserver(collect);
    added?.observe(box, { childList: true });
    return () => { seen?.disconnect(); added?.disconnect(); };
  }, [box]);
  return [setBox, widths];
}
