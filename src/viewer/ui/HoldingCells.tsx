/// <reference lib="esnext" />
import type { TypedColumn } from '../../shared/typed-columns';
import type { Holding } from '../app/ranges-view';
import { t } from '../app/i18n';
import type { HeadColumn } from './TypedHead';
import { qty, signedPct, signedUsd, tone, usd } from '../app/format';
import { TickerButton } from './TickerButton';

// The cells every ⤢ table of a Summary card has for a symbol held over the shown accounts (app/derive.ts Holding): the
// symbol with its sector and name, the last price with today's move, and the shares, value and total gain at the end.
// The columns and cells of the 52-week table (RangeTable)
type Col<T> = TypedColumn<T> & HeadColumn;

export const symbolCol = <T extends Holding>(): Col<T> => ({ key: 'symbol', label: t('Symbol'), text: (r) => `${r.symbol} ${r.sector ?? ''} ${r.description}` });
export const lastPriceCol = <T extends Holding>(): Col<T> => ({ key: 'lastPrice', label: t('Last price'), text: (r) => usd(r.lastPrice), value: (r) => r.lastPrice, right: true });
export const holdingCols = <T extends Holding>(): Col<T>[] => [
  { key: 'shares', label: t('Shares'), text: (r) => qty(r.shares), value: (r) => r.shares, right: true },
  { key: 'value', label: t('Value'), text: (r) => usd(r.value), value: (r) => r.value, right: true },
  { key: 'totalGl', label: t('Total'), text: (r) => signedUsd(r.totalGl), value: (r) => r.totalGl, right: true },
];

/** the row's classes: a thin line above, the cells padded */
export const HOLDING_ROW = 'border-t border-slate-100 dark:border-slate-800 [&>td]:px-2 [&>td]:py-1.5';

export function SymbolCell({ r }: { r: Holding }) {
  return <td className="max-w-[18rem]"><div><span className="font-semibold"><TickerButton symbol={r.symbol} p={r} /></span> <span className="text-xs text-muted">{r.sector ?? ''}</span></div><div className="truncate text-xs text-muted" title={r.description}>{r.description}</div></td>;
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
