import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { resample, valueRange, type Point } from '../../shared/history';
import { chartFrame } from '../app/chart-frame';
import { ChartGrid } from './ChartGrid';
import { ChartTip } from './ChartTip';
import { shortUsd, siteDate, usd } from './format';
import { useBoxWidth } from './useBoxWidth';

// A light SVG line chart in the Fidelity look: the line with a soft fill over the shared grid (ChartGrid: five value
// levels on the right, three when the rounded labels would repeat, dates below, each centred under its grid line, the
// first day at the left edge and the last at the right), a crosshair with the date and value under the pointer
// (ChartTip). Sizes itself to its box (useBoxWidth)
export function LineChart({ points, height = 220, up }: { points: Point[]; height?: number; up: boolean }) {
  const { box, width } = useBoxWidth();
  const [hover, setHover] = useState<number | null>(null);
  // each chart's own fill: with one id for all, every chart on the page took the first chart's gradient (owner 2026-12-05:
  // "why green on edge but red in area?" - the 401k line was green, its area the red of the Fidelity chart above it)
  const fillId = `fa-fill-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  // morph between periods (owner 2026-11-24): the line in chart units (0 = bottom, 1 = top) is kept; when the period
  // changes the old line is blended into the new one over 300 ms, then the exact line is drawn again
  const N = Math.min(400, Math.max(2, points.length));
  const norm = useMemo(() => {
    if (points.length < 2) return [];
    const v = points.map((p) => p.value);
    const { min: lo, max: hi } = valueRange(v);
    return v.map((x) => (x - lo) / (hi - lo));
  }, [points]);
  const shown = useRef<number[] | null>(null);
  const [blend, setBlend] = useState<number[] | null>(null);
  const shape = points.length ? `${points[0]!.date}|${points[points.length - 1]!.date}|${points.length}` : '';
  useEffect(() => {
    const from = shown.current;
    const to = resample(norm, N);
    shown.current = to;
    const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!from || !to.length || reduced) return undefined;
    const a = resample(from, N);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 300);
      const e = 1 - (1 - k) ** 3;
      setBlend(k < 1 ? to.map((y, i) => a[i]! + (y - a[i]!) * e) : null);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [shape]);
  if (points.length < 2) return <div ref={box} style={{ height }} />;
  const dates = points.map((p) => p.date);
  const frame = chartFrame({ values: points.map((p) => p.value), count: points.length, width, height, label: shortUsd, lastDate: siteDate(dates[dates.length - 1]) });
  const { pad, w, h, y } = frame;
  const x = (i: number) => pad.l + (i / (points.length - 1)) * w;
  const line = blend
    ? blend.map((u, i) => `${i ? 'L' : 'M'}${(pad.l + (i / (blend.length - 1)) * w).toFixed(1)},${(pad.t + (1 - u) * h).toFixed(1)}`).join('')
    : points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const area = `${line}L${(pad.l + w).toFixed(1)},${pad.t + h}L${pad.l},${pad.t + h}Z`;
  const color = up ? 'var(--gain)' : 'var(--loss)';
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - pad.l) / w) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const hp = hover === null ? null : points[hover]!;
  return (
    <div ref={box} className="relative w-full select-none" style={{ height }} data-chart>
      {/* a vertical swipe over the chart scrolls the page on a phone (touch-pan-y; touch-none held the page still); a
          sideways finger still moves the crosshair, and when the browser takes the swipe for the page it cancels the
          pointer, so the crosshair goes away */}
      <svg width={width} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} onPointerCancel={() => setHover(null)} className="block touch-pan-y">
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <ChartGrid frame={frame} width={width} height={height} x={x} dates={dates} label={shortUsd}>
          <path d={area} fill={`url(#${fillId})`} data-fill={fillId} />
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        </ChartGrid>
        {hp && (
          <g>
            <line x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={pad.t + h} stroke="currentColor" strokeOpacity="0.35" />
            <circle cx={x(hover!)} cy={y(hp.value)} r="4" fill={color} />
          </g>
        )}
      </svg>
      {hp && (
        <ChartTip at={x(hover!)} width={width}>
          <span className="num font-semibold">{usd(hp.value)}</span> <span className="text-slate-500 dark:text-slate-400">{siteDate(hp.date)}</span>
        </ChartTip>
      )}
    </div>
  );
}
