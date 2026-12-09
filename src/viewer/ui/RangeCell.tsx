/// <reference lib="esnext" />
import { posIn } from '../app/ranges-view';
import { RangeBar } from './RangeBar';
import { DASH, usd } from '../app/format';

/**
 * A price range in a table cell: the bar with the diamond at the last price, the low and the high under it (Fidelity's
 * 52W range of Positions; our range columns show percents, ui/RangePct.tsx). The cell fills its column, at most 7rem: on a phone the two prices wrap onto a
 * second line instead of running into the next column. No range: "--", with the tooltip saying why when one is given
 */
export function RangeCell({ last, low, high, title }: { last?: number; low?: number; high?: number; title?: string }) {
  const r = posIn(last, low, high);
  if (r === null) return title ? <span title={title}>{DASH}</span> : <>{DASH}</>;
  return (
    <span data-range className="inline-flex w-full min-w-0 max-w-[7rem] flex-col items-stretch gap-0.5 align-middle" title={title}>
      <RangeBar pos={r} shape="diamond" />
      <span className="flex flex-wrap justify-between gap-x-1 text-[10px] leading-tight text-slate-500 dark:text-slate-400"><span>{usd(low)}</span><span className="ml-auto">{usd(high)}</span></span>
    </span>
  );
}
