/// <reference lib="esnext" />
import { dayNumber } from '../../shared/dates';
import type { Point } from '../../shared/history';
import { shortUsd, siteDate } from '../app/format';

// Two lines of dollars over one time axis (rules/reusable-components.md): the Growth analytics Portfolio value card, the
// balance in the theme colour and the money put in dashed. Every point stands at its date; the y scale fits both lines
const W = 600;
const H = 180;
export function TwoLines({ main, other, name }: { main: readonly Point[]; other: readonly Point[]; name: string }) {
  if (main.length < 2) return null;
  const d0 = dayNumber(main[0]!.date);
  const span = Math.max(1, dayNumber(main[main.length - 1]!.date) - d0);
  const all = [...main, ...other].map((p) => p.value);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const x = (p: Point) => ((dayNumber(p.date) - d0) / span) * W;
  const y = (p: Point) => H - ((p.value - lo) / Math.max(1e-9, hi - lo)) * (H - 8) - 4;
  const line = (ps: readonly Point[]) => ps.map((p) => `${x(p).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  return (
    <div data-two-lines={name}>
      <div className="flex gap-2">
      <div className="flex flex-none flex-col justify-between text-xs text-muted" data-axis-y><span className="num" data-axis="hi">{shortUsd(hi)}</span><span className="num" data-axis="lo">{shortUsd(lo)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 min-w-0 flex-1" role="img">
        <polyline points={line(other)} fill="none" stroke="var(--muted)" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" data-line="other" />
        <polyline points={line(main)} fill="none" stroke="var(--brand)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" data-line="main" />
      </svg>
      </div>
      <div className="flex justify-between pl-12 text-xs text-muted"><span>{siteDate(main[0]!.date)}</span><span>{siteDate(main[main.length - 1]!.date)}</span></div>
    </div>
  );
}
