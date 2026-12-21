/// <reference lib="esnext" />
import { scalePos } from '../app/metrics';
import { RangeBar } from './RangeBar';

// A scale from `min` to `max` with the marker of the portfolio on it and, when given, labelled ticks (the Market at beta 1)
// under the Metrics page's P/E, beta, Sharpe and Sortino cards (rules/reusable-components.md). The place of the marker is
// scalePos (app/metrics.ts): a value off the scale sits at its end. `value` null draws the track with no marker
export interface ScaleTick { at: number; label: string }
export function ScaleBar({ value, min, max, ticks = [], format = String, name }: { value: number | null; min: number; max: number; ticks?: readonly ScaleTick[]; format?: (n: number) => string; name: string }) {
  return (
    <div className="flex flex-col gap-1" data-scale={name}>
      <div className="relative">
        {value === null ? <span className="block h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700" /> : <RangeBar pos={scalePos(value, min, max)} color="var(--brand)" className="block h-2 w-full" title={format(value)} />}
        {ticks.map((k) => <span key={k.label} className="absolute top-0 h-2 w-px bg-slate-500 dark:bg-slate-300" style={{ left: `${scalePos(k.at, min, max) * 100}%` }} data-scale-tick={k.label} />)}
      </div>
      <div className="relative h-4 text-xs text-muted">
        <span className="num absolute left-0">{format(min)}</span>
        {ticks.map((k) => <span key={k.label} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${scalePos(k.at, min, max) * 100}%` }}>{k.label}</span>)}
        <span className="num absolute right-0">{format(max)}</span>
      </div>
    </div>
  );
}
