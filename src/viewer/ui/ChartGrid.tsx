/// <reference lib="esnext" />
import type { ChartFrame } from '../app/chart-frame';
import { siteDate } from '../app/format';

// The grid of a chart in the Fidelity look (app/chart-frame.ts gives its geometry): the value lines with their labels at
// the right edge of the box, the inner date lines each with its date centred under it, the plot (`children`) over them,
// and the series' first day at the plot's left edge and its last at the right (owner 2026-12-03: "similarly like we
// have Dec 3 for today, we should have see beginning date on the left"). Drawn inside the chart's <svg>
export function ChartGrid({ frame, width, height, x, dates, label, children }: {
  frame: ChartFrame;
  width: number;
  height: number;
  /** the x of an item */
  x: (i: number) => number;
  /** the date of every item, oldest first */
  dates: readonly string[];
  /** the text of a value line */
  label: (v: number) => string;
  children: React.ReactNode;
}) {
  const { levels, columns, pad, w, h, y } = frame;
  return (
    <>
      {levels.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={pad.l + w} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity="0.15" strokeDasharray="4 4" />
          <text x={width} y={y(v) + 4} fontSize="11" textAnchor="end" fill="currentColor" fillOpacity="0.6" data-level>{label(v)}</text>
        </g>
      ))}
      {columns.map((i) => (
        <g key={`x${i}`}>
          <line x1={x(i)} x2={x(i)} y1={pad.t} y2={pad.t + h} stroke="currentColor" strokeOpacity="0.15" strokeDasharray="4 4" />
          <text x={x(i)} y={height - 6} fontSize="11" textAnchor="middle" fill="currentColor" fillOpacity="0.6" data-column>{siteDate(dates[i]!)}</text>
        </g>
      ))}
      {children}
      <text x={pad.l} y={height - 6} fontSize="11" textAnchor="start" fill="currentColor" fillOpacity="0.6" data-first-date>{siteDate(dates[0]!)}</text>
      <text x={pad.l + w} y={height - 6} fontSize="11" textAnchor="end" fill="currentColor" fillOpacity="0.6" data-last-date>{siteDate(dates[dates.length - 1]!)}</text>
    </>
  );
}
