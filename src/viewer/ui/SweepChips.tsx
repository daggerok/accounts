/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { isSellChip, type Sweep } from '../../shared/price-candles';
import { CellScroll } from './CellScroll';
import { sweepTitle } from './LevelHints';
import { DASH } from '../app/format';

// The Sweep chips of a symbol (owner 2026-12-07, plan swing-low-screener: "Sweep" with short codes, the words in the
// tooltip), one component for the Positions cell and the Summary card: a swept low (PWL ... PYL) in slate, a swept high
// and ATH in the theme colour, never green or red (they are signals, not a profit or a loss). Each chip's tooltip tells
// the level, the candle's dates, its close and a partial listing candle. The chips stay on one line, so a row keeps its
// height; more than the cell shows scroll inside it (CellScroll). Nothing swept: "--" (`empty`)
const LOW = 'border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300';
const HIGH = 'border-[var(--brand-ring)] bg-[var(--brand-soft)] text-[var(--brand-strong)]';

export function SweepChips({ p, list, empty = DASH }: { p: Position; list: readonly Sweep[]; empty?: string }) {
  if (!list.length) return <span>{empty}</span>;
  return (
    <CellScroll className="sweep-chips">
      <span className="inline-flex items-center gap-1 align-middle" data-sweeps>
        {list.map((s) => (
          <span key={s.chip} className={`whitespace-nowrap rounded border px-1 text-[11px] font-semibold leading-4 tracking-wide ${isSellChip(s.chip) ? HIGH : LOW}`} title={sweepTitle(p, s)} data-sweep={s.chip}>{s.chip}</span>
        ))}
      </span>
    </CellScroll>
  );
}
