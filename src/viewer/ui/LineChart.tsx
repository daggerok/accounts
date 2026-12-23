import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { dayNumber } from '../../shared/dates';
import { resample, resampleAt, valueRange, type Point } from '../../shared/history';
import type { Span } from '../../shared/viewport';
import { changePct, onScaleOf } from '../app/candle-view';
import { chartFrame, timePlaces, timeShares } from '../app/chart-frame';
import { lineWindow, spanOf, LINE_MIN } from '../app/chart-window';
import { ChartGrid } from './ChartGrid';
import { ChartTip } from './ChartTip';
import { shortUsd, signedPct, siteDate, usd } from '../app/format';
import { useBoxWidth } from './useBoxWidth';
import { useChartWindow, useSpan } from './useChartWindow';

// A light SVG line chart in the Fidelity look: the line with a soft fill over the shared grid (ChartGrid: five value
// levels on the right, three when the rounded labels would repeat, dates below, each centred under its grid line, the
// first day at the left edge and the last at the right), a crosshair with the date and value under the pointer
// (ChartTip). Sizes itself to its box (useBoxWidth)
// A time axis (owner 2026-12-07: "x axis by date"): every point stands at its date, so a stretch with two values a month
// and one with a value every day keep their real lengths; zoom and pan move by time too
// Zoom and pan (plan accounts-candles-plan, phase 4): `points` is the whole series, `from` the first point of the chosen
// period (its base close); the chart shows the period until a gesture (ui/useChartWindow.ts) zooms or pans it, then the
// span of dates in `span` (the caller's with `onSpan`, else its own). No floor: a zoom out stops at the whole series.
// The y scale fits the points shown. `plainWheel`: the ⤢ window, where a plain wheel zooms
// `percent`: the % line of a balance chart (owner 2026-12-08, answer 1a): the levels and the crosshair say each value
// against the first point shown, `balanceAt` adds the dollars of that day to the crosshair
// `other`: a second dashed line on the same days as `points` (the S&P 500 of the Growth analytics Performance card), drawn
// from the same height as the main one at the first point shown, so both say their change since that day; needs `percent`
export function LineChart({ points, height = 220, up, from = 0, span, onSpan, plainWheel = false, percent = false, balanceAt, other }: {
  points: Point[]; height?: number; up: boolean; from?: number;
  span?: Span | null; onSpan?: (span: Span | null) => void; plainWheel?: boolean;
  percent?: boolean; balanceAt?: (date: string) => number | null;
  other?: { name: string; points: readonly Point[] };
}) {
  const { box, width } = useBoxWidth();
  const [spanNow, setSpan] = useSpan(span, onSpan);
  const { home, win } = lineWindow(points, from, spanNow);
  const { hover, placing } = useChartWindow(box, { win, min: LINE_MIN, max: points.length, plainWheel, onWin: (w) => setSpan(spanOf(points, w, home)) });
  const days = useMemo(() => points.map((p) => dayNumber(p.date)), [points]);
  const shownPoints = useMemo(() => points.slice(win.from, win.to + 1), [points, win.from, win.to]);
  const at = useMemo(() => timeShares(days, win), [days, win.from, win.to]);
  // each chart's own fill: with one id for all, every chart on the page took the first chart's gradient (owner 2026-12-05:
  // "why green on edge but red in area?" - the 401k line was green, its area the red of the Fidelity chart above it)
  const fillId = `fa-fill-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  // morph between periods (owner 2026-11-24): the line in chart units (0 = bottom, 1 = top) is kept; when the period
  // changes the old line is blended into the new one over 300 ms, then the exact line is drawn again. Only a new period
  // (or new data) morphs, never a zoom or a pan: the shape is the period's, not the window's. The blend is sampled at equal
  // steps of time, so it ends on the line as the time axis draws it
  const second = useMemo(() => (percent && other ? onScaleOf(shownPoints, other.points.slice(win.from, win.to + 1)) : []), [percent, other, shownPoints, win.from, win.to]);
  const N = Math.min(400, Math.max(2, shownPoints.length));
  const norm = useMemo(() => {
    if (shownPoints.length < 2) return [];
    const v = shownPoints.map((p) => p.value);
    const { min: lo, max: hi } = valueRange(v.concat(second));
    return resampleAt(at, v.map((x) => (x - lo) / (hi - lo)), N);
  }, [shownPoints, second, at, N]);
  const shown = useRef<number[] | null>(null);
  const [blend, setBlend] = useState<number[] | null>(null);
  const shape = points.length ? `${points[home.from]!.date}|${points[points.length - 1]!.date}|${home.to - home.from + 1}` : '';
  useEffect(() => {
    const from = shown.current;
    const to = norm;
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
  // a zoom or a pan: the next morph starts from the line as it is drawn now
  useEffect(() => { shown.current = norm; }, [norm]);
  if (shownPoints.length < 2) return <div ref={box} style={{ height }} />;
  const dates = shownPoints.map((p) => p.date);
  const base = shownPoints[0]!.value;
  const label = percent ? (v: number) => signedPct(changePct(v, base)) : shortUsd;
  const frame = chartFrame({ values: shownPoints.map((p) => p.value).concat(second), at, width, height, label, lastDate: siteDate(dates[dates.length - 1]) });
  const { pad, w, h, y } = frame;
  const place = timePlaces(days, win, frame);
  placing.current = place;
  // the x of a point shown, by its date
  const x = (i: number) => place.x(i + win.from);
  const line = blend
    ? blend.map((u, i) => `${i ? 'L' : 'M'}${(pad.l + (i / (blend.length - 1)) * w).toFixed(1)},${(pad.t + (1 - u) * h).toFixed(1)}`).join('')
    : shownPoints.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const area = `${line}L${(pad.l + w).toFixed(1)},${pad.t + h}L${pad.l},${pad.t + h}Z`;
  const color = up ? 'var(--gain)' : 'var(--loss)';
  const hp = hover !== null && hover >= win.from && hover <= win.to ? points[hover]! : null;
  const hSecond = hp ? second[hover! - win.from] : undefined;
  const hx = hp ? place.x(hover!) : 0;
  const hBalance = hp && percent ? balanceAt?.(hp.date) ?? null : null;
  return (
    // a vertical swipe over the chart scrolls the page on a phone (touch-pan-y; touch-none held the page still); a
    // sideways finger pans, two pinch (useChartWindow); when the browser takes the swipe for the page it cancels the
    // pointer, so the crosshair goes away
    <div ref={box} className="relative w-full touch-pan-y select-none" style={{ height }} data-tips data-chart data-line-chart data-window={`${win.from}-${win.to}`}>
      <svg width={width} height={height} className="block">
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <ChartGrid frame={frame} width={width} height={height} x={x} dates={dates} label={label}>
          <path d={area} fill={`url(#${fillId})`} data-fill={fillId} />
          {second.length > 1 && <path d={second.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')} fill="none" stroke="var(--muted)" strokeWidth="2" strokeDasharray="6 5" strokeLinejoin="round" data-line="other" />}
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" data-line="main" />
        </ChartGrid>
        {hp && (
          <g>
            <line x1={hx} x2={hx} y1={pad.t} y2={pad.t + h} stroke="currentColor" strokeOpacity="0.35" />
            <circle cx={hx} cy={y(hp.value)} r="4" fill={color} />
          </g>
        )}
      </svg>
      {hp && (
        <ChartTip at={hx} width={width} fit={!!other}>
          <span className="num font-semibold">{percent ? signedPct(changePct(hp.value, base)) : usd(hp.value)}</span>{hBalance !== null && <span className="num"> {usd(hBalance)}</span>}{hSecond !== undefined && <span className="num text-muted"> {other!.name} {signedPct(changePct(hSecond, base))}</span>} <span className="text-muted">{siteDate(hp.date)}</span>
        </ChartTip>
      )}
    </div>
  );
}
