/// <reference lib="esnext" />
import { useEffect, useState } from 'react';

// The width of a box in pixels, followed on every resize (a window resize, a slid panel, a dragged border); 0 until drawn.
// A callback ref, so a box that appears later (inside a window opened afterwards) is measured as soon as it is there
export function useWidth<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [box, setBox] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box) return undefined;
    const measure = (): void => setWidth(box.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const seen = new ResizeObserver(measure);
    seen.observe(box);
    return () => seen.disconnect();
  }, [box]);
  return [setBox, width];
}
