/// <reference lib="esnext" />
import { useState } from 'react';
import type { Candle } from '../../shared/candles';
import { candleChange } from '../app/candle-view';
import { chartFrame, slots } from '../app/chart-frame';
import { t } from '../app/i18n';
import { candleColors } from '../app/tv-chart';
import { ChartGrid } from './ChartGrid';
import { ChartTip } from './ChartTip';
import { signedPct, siteDate, usd } from './format';
import { useBoxWidth } from './useBoxWidth';
import { useDark } from './useDark';

// OHLC candles of a balance (plan accounts-candles-plan, owner 2026-12-07) on the grid of LineChart (ChartGrid): each
// candle in its own slot (app/chart-frame.ts slots), the wick from the high to the low, the body from the open to the
// close, in the owner's TradingView colours (app/tv-chart.ts candleColors: up = the palette accent, down = white in the
// dark theme, dark grey with a black outline in the light one). A bucket that is not over yet is drawn see-through with a
// dashed outline. The crosshair's tooltip: the bucket's first and last close, open, high, low and close, the change, how
// many closes the high and low are of, and in Return mode the balance at the close
// `format`: a value in the tooltip (dollars or a unit price), `label`: a value line; `balanceAt`: the balance on a day
export function CandleChart({ candles, height = 220, format, label, balanceAt }: {
  candles: readonly Candle[];
  height?: number;
  format: (v: number) => string;
  label: (v: number) => string;
  balanceAt?: (date: string) => number | null;
}) {
  const { box, width } = useBoxWidth();
  const dark = useDark();
  const [hover, setHover] = useState<number | null>(null);
  if (!candles.length) return <div ref={box} style={{ height }} />;
  const last = candles[candles.length - 1]!;
  // the first date at the left edge is where the first candle starts, the rest are each candle's last close
  const dates = candles.map((c, i) => (i === 0 ? c.from : c.date));
  const frame = chartFrame({ values: candles.reduce<number[]>((all, c) => all.concat([c.high, c.low]), []), count: candles.length, width, height, label, lastDate: siteDate(last.date) });
  const { pad, h, y } = frame;
  const { x, body, at } = slots(candles.length, frame);
  const colors = candleColors(dark, 'var(--brand)');
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => setHover(at(e.clientX - e.currentTarget.getBoundingClientRect().left));
  const hc = hover === null ? null : candles[hover] ?? null;
  const change = hc ? candleChange(hc) : null;
  const balance = hc && balanceAt ? balanceAt(hc.date) : null;
  return (
    <div ref={box} className="relative w-full select-none" style={{ height }} data-chart data-candle-chart>
      {/* touch-pan-y as on the line: a vertical swipe scrolls the page on a phone */}
      <svg width={width} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} onPointerCancel={() => setHover(null)} className="block touch-pan-y">
        <ChartGrid frame={frame} width={width} height={height} x={x} dates={dates} label={label}>
          {candles.map((c, i) => {
            const up = c.close >= c.open;
            const top = y(Math.max(c.open, c.close));
            const tall = Math.max(1, y(Math.min(c.open, c.close)) - top);
            return (
              <g key={c.key} data-candle={up ? 'up' : 'down'} data-live={c.live ? '' : undefined}>
                <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} stroke={up ? colors.wickUp : colors.wickDown} strokeWidth="1" />
                <rect x={x(i) - body / 2} y={top} width={body} height={tall}
                  fill={up ? colors.up : colors.down} fillOpacity={c.live ? 0.35 : 1}
                  stroke={up ? colors.borderUp : colors.borderDown} strokeWidth="1" strokeDasharray={c.live ? '2 2' : undefined} />
              </g>
            );
          })}
        </ChartGrid>
        {hc && <line x1={x(hover!)} x2={x(hover!)} y1={pad.t} y2={pad.t + h} stroke="currentColor" strokeOpacity="0.35" pointerEvents="none" />}
      </svg>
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
