/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import type { TypedColumn } from '../../shared/typed-columns';
import { rangeRows, type RangeRow } from '../app/ranges-view';
import { t } from '../app/i18n';
import { HOLDING_ROW, HoldingCells, LastPriceCell, SymbolCell, holdingCols, lastPriceCol, symbolCol } from './HoldingCells';
import { RangeBar } from './RangeBar';
import type { HeadColumn } from './TypedHead';
import { ZoomTable } from './ZoomTable';
import { pct, signedPct, signedUsd, usd } from '../app/format';

// the big 52-week table (owner 2026-11-24: "more info here"): highs and lows apart, where the price sits in its range,
// how far from the high and the low, today's move and what is held in the shown accounts. One head for both parts: a
// sort or a filter works inside each; with no sort chosen the nearest to the high and to the low come first
type RangeLine = RangeRow & { high: boolean };
const RANGE_COLS = (by: 'pct' | 'usd'): (TypedColumn<RangeLine> & HeadColumn)[] => [
  symbolCol<RangeLine>(),
  { key: 'pos', label: t('52-week range'), text: (r) => pct(r.pos * 100), value: (r) => r.pos * 100 },
  lastPriceCol<RangeLine>(),
  by === 'usd'
    ? { key: 'fromHigh', label: t('From the high'), text: (r) => signedUsd(r.fromHighUsd), value: (r) => r.fromHighUsd }
    : { key: 'fromHigh', label: t('From the high'), text: (r) => signedPct(r.fromHigh), value: (r) => r.fromHigh },
  by === 'usd'
    ? { key: 'fromLow', label: t('From the low'), text: (r) => signedUsd(r.fromLowUsd), value: (r) => r.fromLowUsd }
    : { key: 'fromLow', label: t('From the low'), text: (r) => signedPct(r.fromLow), value: (r) => r.fromLow },
  ...holdingCols<RangeLine>(),
];

export function RangeTable({ highs, lows, by = 'pct' }: { highs: Position[]; lows: Position[]; by?: 'pct' | 'usd' }) {
  const all: RangeLine[] = rangeRows(highs).sort((a, b) => b.pos - a.pos).map((r) => ({ ...r, high: true }))
    .concat(rangeRows(lows).sort((a, b) => a.pos - b.pos).map((r) => ({ ...r, high: false })));
  const section = (title: string, cls: string, rows: RangeLine[], high: boolean) => rows.length > 0 && (
    <tbody>
      <tr data-row-key={high ? 'high-title' : 'low-title'}><td colSpan={8} className={`px-2 pt-4 pb-1 text-sm font-semibold ${cls}`}>{title}</td></tr>
      {rows.map((r) => (
        <tr key={r.symbol} data-row-key={`${high ? 'high' : 'low'}-${r.symbol}`} className={HOLDING_ROW}>
          <SymbolCell r={r} />
          <td>
            <div className="flex items-center justify-end gap-2 num text-xs text-muted">
              <span>{usd(r.low52)}</span>
              <RangeBar pos={r.pos} color={high ? 'var(--gain)' : 'var(--loss)'} className="w-24 flex-none" title={pct(r.pos * 100)} />
              <span>{usd(r.high52)}</span>
            </div>
          </td>
          <LastPriceCell r={r} />
          <td className="num text-right">{by === 'usd' ? signedUsd(r.fromHighUsd) : signedPct(r.fromHigh)}</td>
          <td className="num text-right">{by === 'usd' ? signedUsd(r.fromLowUsd) : signedPct(r.fromLow)}</td>
          <HoldingCells r={r} />
        </tr>
      ))}
    </tbody>
  );
  return (
    <ZoomTable cols={RANGE_COLS(by)} rows={all} name="range-table" className="w-full whitespace-nowrap text-sm"
      body={(shown, noMatch) => (
        <>
          {section(t('Near the high'), 'gain', shown.filter((r) => r.high), true)}
          {section(t('Near the low'), 'loss', shown.filter((r) => !r.high), false)}
          {noMatch && <tbody>{noMatch}</tbody>}
        </>
      )} />
  );
}
