/// <reference lib="esnext" />
import { useEffect, useState } from 'react';

// The widths in pixels of every child of a box, followed on every resize; empty until drawn. For invisible copies of a
// row in its several looks (words, letters), to pick the widest look that still fits (app/head-fit.ts). A callback ref,
// so a box inside a window opened later is measured as soon as it is there; clientWidth, so an opening zoom's scale
// does not change the numbers
export function useWidths<T extends HTMLElement>(): [(el: T | null) => void, number[]] {
  const [box, setBox] = useState<T | null>(null);
  const [widths, setWidths] = useState<number[]>([]);
  useEffect(() => {
    if (!box) return undefined;
    const kids = Array.from(box.children) as HTMLElement[];
    const measure = (): void => {
      const next = kids.map((k) => k.clientWidth);
      setWidths((was) => (was.length === next.length && was.every((w, i) => w === next[i]) ? was : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const seen = new ResizeObserver(measure);
    kids.forEach((k) => seen.observe(k));
    return () => seen.disconnect();
  }, [box]);
  return [setBox, widths];
}
