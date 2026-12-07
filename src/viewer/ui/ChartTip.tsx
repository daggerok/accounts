/// <reference lib="esnext" />

// The tooltip of a chart's crosshair: one line above the chart, over the period change text (owner 2026-11-24: the box
// hid the line; while a value is pointed at, that text matters less), so the line under the cursor stays visible. It
// starts 90 px left of the crosshair at `at` and stays inside the chart's `width`
export function ChartTip({ at, width, children }: { at: number; width: number; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs shadow dark:border-slate-700 dark:bg-slate-800"
      style={{ left: Math.min(Math.max(0, at - 90), width - 190) }} data-chart-tip>
      {children}
    </div>
  );
}
