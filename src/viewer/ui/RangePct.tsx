/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import type { RangeWindow } from '../../shared/price-ranges';
import { windowPct } from '../app/ranges-view';
import { RangeBar } from './RangeBar';
import { rangeTitle } from './RangeHints';
import { DASH, pct } from '../app/format';

/**
 * A range column of Positions (1W range % to 10Y range %, 52W range % the 1Y one; owner 2026-12-07: "all our ranges also
 * should be % based"): where the last price sits in the window, 0..100%, with a thin bar under the number as wide as the
 * cell (it never widens the column); the dollar low and high, their days and the source in the tooltip. No window: "--"
 * with the reason in the tooltip. Its own component, so the tooltip words are made only for the cells drawn
 */
export function RangePctCell({ p, w }: { p: Position; w: RangeWindow }) {
  const v = windowPct(p, w);
  const title = rangeTitle(p, w);
  if (v === null) return <span title={title}>{DASH}</span>;
  return (
    <span data-range-pct className="inline-flex w-full min-w-0 max-w-[7rem] flex-col items-stretch gap-1 align-middle" title={title}>
      <span>{pct(v)}</span>
      <RangeBar pos={v / 100} shape="diamond" />
    </span>
  );
}
