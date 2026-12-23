/// <reference lib="esnext" />
import { useLayoutEffect, useRef, useState } from 'react';

// The tooltip of a chart's crosshair: one line above the chart, over the period change text (owner 2026-11-24: the box
// hid the line; while a value is pointed at, that text matters less), so the line under the cursor stays visible. It
// starts 90 px left of the crosshair at `at` and stays inside the chart's `width`, taken as 190 px wide; `fit`: measured
// instead (a candle's tip has four lines, a tip with a second line's value is longer; at the right edge they were cut off)
export function ChartTip({ at, width, children, fit = false }: { at: number; width: number; children: React.ReactNode; fit?: boolean }) {
  const tip = useRef<HTMLDivElement>(null);
  const [span, setSpan] = useState(190);
  useLayoutEffect(() => {
    const w = fit ? tip.current?.offsetWidth ?? 190 : 190;
    if (w !== span) setSpan(w);
  });
  return (
    <div ref={tip} className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs shadow dark:border-slate-700 dark:bg-slate-800"
      style={{ left: Math.max(0, Math.min(Math.max(0, at - 90), width - span)) }} data-chart-tip>
      {children}
    </div>
  );
}
