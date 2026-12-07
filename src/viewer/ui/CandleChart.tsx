/// <reference lib="esnext" />
import type { Candle } from '../../shared/candles';
import type { Span, Win } from '../../shared/viewport';
import { candleChange } from '../app/candle-view';
import { chartFrame, slots } from '../app/chart-frame';
import { CANDLE_MIN, candleWindow, spanOf } from '../app/chart-window';
import { t } from '../app/i18n';
import { candleColors } from '../app/tv-chart';
import { ChartGrid } from './ChartGrid';
import { ChartTip } from './ChartTip';
import { signedPct, siteDate, usd } from './format';
import { useBoxWidth } from './useBoxWidth';
import { useChartWindow, useSpan } from './useChartWindow';
import { useDark } from './useDark';

// OHLC candles of a balance (plan accounts-candles-plan, owner 2026-12-07) on the grid of LineChart (ChartGrid): each
// candle in its own slot (app/chart-frame.ts slots), the wick from the high to the low, the body from the open to the
// close, in the owner's TradingView colours (app/tv-chart.ts candleColors: up = the palette accent, down = white in the
// dark theme, dark grey with a black outline in the light one). A bucket that is not over yet is drawn see-through with a
// dashed outline. The crosshair's tooltip: the bucket's first and last close, open, high, low and close, the change, how
// many closes the high and low are of, and in Return mode the balance at the close
// `format`: a value in the tooltip (dollars or a unit price), `label`: a value line; `balanceAt`: the balance on a day
// Zoom and pan (plan accounts-candles-plan, phase 4): `candles` is the whole series, `from` the first candle of the chosen
// period; gestures as on the line (ui/useChartWindow.ts), `span` and `onSpan` as there. A candle never gets narrower
// than 4 px (3 px body, 1 px gap): the window holds the newest candles that fit and a zoom out stops there; then `fitHint`
// (the interval does not fit, pan or pick a longer one) stands in the chart's top left corner
export function CandleChart({ candles, height = 220, format, label, balanceAt, from = 0, span, onSpan, plainWheel = false, fitHint }: {
  candles: readonly Candle[];
  height?: number;
  format: (v: number) => string;
  label: (v: number) => string;
  balanceAt?: (date: string) => number | null;
  from?: number;
  span?: Span | null;
  onSpan?: (span: Span | null) => void;
  plainWheel?: boolean;
  fitHint?: string;
}) {
  const { box, width } = useBoxWidth();
  const dark = useDark();
  const [spanNow, setSpan] = useSpan(span, onSpan);
  // the frame of a window: the value lines fit its candles, the last date is its last close
  const frameOf = (w: Win) => {
    const part = candles.slice(w.from, w.to + 1);
    return chartFrame({ values: part.reduce<number[]>((all, c) => all.concat([c.high, c.low]), []), count: part.length, width, height, label, lastDate: siteDate(part[part.length - 1]!.date) });
  };
  const cw = candles.length ? candleWindow(candles, from, spanNow, frameOf) : null;
  const win = cw?.win ?? { from: 0, to: -1 };
  const { hover, placing } = useChartWindow(box, { count: candles.length, win, min: CANDLE_MIN, max: cw?.max ?? 1, plainWheel, onWin: (w) => { if (cw) setSpan(spanOf(candles, w, cw.home)); } });
  if (!cw) return <div ref={box} style={{ height }} />;
  const shownCandles = candles.slice(win.from, win.to + 1);
  // the first date at the left edge is where the first candle starts, the rest are each candle's last close
  const dates = shownCandles.map((c, i) => (i === 0 ? c.from : c.date));
  const { frame } = cw;
  const { pad, h, y } = frame;
  const place = slots(shownCandles.length, frame, win.from);
  placing.current = place;
  const { x, body } = place;
  const colors = candleColors(dark, 'var(--brand)');
  const hc = hover !== null && hover >= win.from && hover <= win.to ? candles[hover] ?? null : null;
  const change = hc ? candleChange(hc) : null;
  const balance = hc && balanceAt ? balanceAt(hc.date) : null;
  return (
    // touch-pan-y as on the line: a vertical swipe scrolls the page on a phone
    <div ref={box} className="relative w-full touch-pan-y select-none" style={{ height }} data-chart data-candle-chart data-window={`${win.from}-${win.to}`} data-fit={cw.max}>
      <svg width={width} height={height} className="block">
        <ChartGrid frame={frame} width={width} height={height} x={(i) => x(i + win.from)} dates={dates} label={label}>
          {shownCandles.map((c, k) => {
            const i = k + win.from;
            const up = c.close >= c.open;
            const top = y(Math.max(c.open, c.close));
            const tall = Math.max(1, y(Math.min(c.open, c.close)) - top);
            return (
              <g key={c.key} data-candle={up ? 'up' : 'down'} data-live={c.live ? '' : undefined}>
                <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} stroke={up ? colors.wickUp : colors.wickDown} strokeWidth="1" />
                {/* the 1 px outline is drawn half outside the rect: inset by it, the body is `body` px wide on screen, so
                    at the floor 3 px with a 1 px gap */}
                <rect x={x(i) - body / 2 + 0.5} y={top} width={Math.max(0.5, body - 1)} height={tall}
                  fill={up ? colors.up : colors.down} fillOpacity={c.live ? 0.35 : 1}
                  stroke={up ? colors.borderUp : colors.borderDown} strokeWidth="1" strokeDasharray={c.live ? '2 2' : undefined} />
              </g>
            );
          })}
        </ChartGrid>
        {hc && <line x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={pad.t + h} stroke="currentColor" strokeOpacity="0.35" pointerEvents="none" />}
      </svg>
      {/* at the floor with more candles than fit: which way to see more (owner 2026-12-07: pan, or pick W -> M by hand) */}
      {cw.atFloor && fitHint && (
        <div className="pointer-events-none absolute top-0 rounded-md bg-white/85 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-900/85 dark:text-slate-300" style={{ left: pad.l }} data-fit-hint>{fitHint}</div>
      )}
      {hc && (
        <ChartTip at={x(hover!)} width={width} fit>
          <div data-candle-tip>
            <div className="text-slate-500 dark:text-slate-400">
              {hc.from === hc.date ? siteDate(hc.date) : `${siteDate(hc.from)} - ${siteDate(hc.date)}`}
              {hc.live && <span className="ml-1">({t('not finished')})</span>}
            </div>
            <div className="num">
              {t('Open {v}', { v: format(hc.open) })} · {t('Close {v}', { v: format(hc.close) })} <span className={change === null ? '' : change >= 0 ? 'gain' : 'loss'}>{signedPct(change)}</span>
            </div>
            <div className="num">
              {t('High {v}', { v: format(hc.high) })} · {t('Low {v}', { v: format(hc.low) })} <span className="text-slate-500 dark:text-slate-400">{hc.n === 1 ? t('of 1 close') : t('of {n} closes', { n: hc.n })}</span>
            </div>
            {balance !== null && <div className="num">{t('Balance at the close {v}', { v: usd(balance) })}</div>}
          </div>
        </ChartTip>
      )}
    </div>
  );
}
