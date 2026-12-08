/// <reference lib="esnext" />
import type { TypedColumn } from '../../shared/typed-columns';
import type { Holding } from '../app/derive';
import { t } from '../app/i18n';
import type { HeadColumn } from './TypedHead';
import { qty, signedPct, signedUsd, tone, usd } from './format';

// The cells every ⤢ table of a Summary card has for a symbol held over the shown accounts (app/derive.ts Holding): the
// symbol with its sector and name, the last price with today's move, and the shares, value and total gain at the end.
// One place for the 52-week table (RangeTable) and the Sweeps table (SweepsTable), their columns and their cells
type Col<T> = TypedColumn<T> & HeadColumn;

export const symbolCol = <T extends Holding>(): Col<T> => ({ key: 'symbol', label: t('Symbol'), text: (r) => `${r.symbol} ${r.sector ?? ''} ${r.description}` });
export const lastPriceCol = <T extends Holding>(): Col<T> => ({ key: 'lastPrice', label: t('Last price'), text: (r) => usd(r.lastPrice), value: (r) => r.lastPrice });
export const holdingCols = <T extends Holding>(): Col<T>[] => [
  { key: 'shares', label: t('Shares'), text: (r) => qty(r.shares), value: (r) => r.shares },
  { key: 'value', label: t('Value'), text: (r) => usd(r.value), value: (r) => r.value },
  { key: 'totalGl', label: t('Total'), text: (r) => signedUsd(r.totalGl), value: (r) => r.totalGl },
];

/** the row's classes: a thin line above, the cells padded */
export const HOLDING_ROW = 'border-t border-slate-100 dark:border-slate-800 [&>td]:px-2 [&>td]:py-1.5';

export function SymbolCell({ r }: { r: Holding }) {
  return <td className="max-w-[18rem]"><div><span className="font-semibold">{r.symbol}</span> <span className="text-xs text-slate-500 dark:text-slate-400">{r.sector ?? ''}</span></div><div className="truncate text-xs text-slate-500 dark:text-slate-400" title={r.description}>{r.description}</div></td>;
}
export function LastPriceCell({ r }: { r: Holding }) {
  return <td className="num text-right"><div className="font-medium">{usd(r.lastPrice)}</div><div className={`text-xs ${tone(r.dayPct)}`}>{signedPct(r.dayPct)}</div></td>;
}
/** the shares, value and total gain cells, in the order of holdingCols */
export function HoldingCells({ r }: { r: Holding }) {
  return (
    <>
      <td className="num text-right">{qty(r.shares)}</td>
      <td className="num text-right">{usd(r.value)}</td>
      <td className={`num text-right ${tone(r.totalGl)}`}><div>{signedUsd(r.totalGl)}</div><div className="text-xs">{signedPct(r.totalGlPct)}</div></td>
    </>
  );
}
