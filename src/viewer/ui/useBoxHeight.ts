import { useEffect, useState } from 'react';

/** the height a box has right now, followed while it changes (0 until it is measured, and with no layout in tests) */
export function useBoxHeight(box: React.RefObject<HTMLElement | null>, on = true): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!on || !el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    setHeight(el.clientHeight);
    return () => ro.disconnect();
  }, [box, on]);
  return height;
}
