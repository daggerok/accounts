/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { isSellChip, type Sweep } from '../../shared/price-candles';
import { CellChip } from './CellChip';
import { CellScroll } from './CellScroll';
import { sweepTitle } from './LevelHints';
import { DASH } from '../app/format';

// The Sweep chips of a symbol (owner 2026-12-07, plan swing-low-screener: "Sweep" with short codes, the words in the
// tooltip), one component for the Positions cell and the Summary card: a swept low (PWL ... PYL) in slate, a swept high
// and ATH in the theme colour, never green or red (they are signals, not a profit or a loss). Each chip's tooltip tells
// the level, the candle's dates, its close and a partial listing candle. The chips stay on one line, so a row keeps its
// height; more than the cell shows scroll inside it (CellScroll). Nothing swept: "--" (`empty`)
export function SweepChips({ p, list, empty = DASH }: { p: Position; list: readonly Sweep[]; empty?: string }) {
  if (!list.length) return <span>{empty}</span>;
  return (
    <CellScroll className="sweep-chips">
      <span className="inline-flex items-center gap-1 align-middle" data-sweeps>
        {list.map((s) => (
          <CellChip key={s.chip} tone={isSellChip(s.chip) ? 'brand' : 'plain'} title={sweepTitle(p, s)} data-sweep={s.chip}>{s.chip}</CellChip>
        ))}
      </span>
    </CellScroll>
  );
}
