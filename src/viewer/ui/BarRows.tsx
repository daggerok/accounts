/// <reference lib="esnext" />
import { FillBar } from './FillBar';
import { rowColor } from './Donut';
import { TickerLogo } from './TickerLogo';

// Rows of a name with a number and a bar (rules/reusable-components.md): the yield or the income of each holding, the
// growth of each holding, the dividends received by holding. `pct` is the bar's length, 0 to 100; `negative` draws it in the loss colour, `color` in any colour (Find the Dip: green above the average, red below)
export interface BarRow { key: string; label: string; text: React.ReactNode; pct: number; note?: string; negative?: boolean; color?: string; /** a second line under the name, free to wrap */ sub?: React.ReactNode; /** the ticker of the row when the label is one: its logo follows the label */ symbol?: string }

export function BarRows({ rows, name }: { rows: readonly BarRow[]; name: string }) {
  return (
    <ul className="flex flex-col gap-2 text-sm" data-bar-rows={name}>
      {rows.map((r, i) => (
        <li key={r.key} data-row-key={r.key}>
          <div className="flex items-baseline justify-between gap-2"><span className="flex min-w-0 items-center"><span className="truncate font-medium" title={r.note}>{r.label}</span>{r.symbol && <TickerLogo symbol={r.symbol} />}</span><span className="num">{r.text}</span></div>
          {r.sub !== undefined && <div className="text-xs">{r.sub}</div>}
          <FillBar className="mt-1" pct={Math.max(1, r.pct)} color={r.color ?? (r.negative ? 'var(--loss)' : rowColor(i, rows.length))} />
        </li>
      ))}
    </ul>
  );
}
