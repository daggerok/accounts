/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';

// The width of a chart's box, followed with a ResizeObserver, never under 200 px; 600 until the box is measured. Shared
// by the charts drawn in SVG (LineChart), which size themselves to their box
export function useBoxWidth(): { box: React.RefObject<HTMLDivElement | null>; width: number } {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setWidth(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setWidth(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return { box, width };
}
