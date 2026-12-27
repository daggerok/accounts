import { useMemo } from 'react';
import { rightCols } from '../app/head-align';
import type { TypedColumn } from '../../shared/typed-columns';
import { DEFAULT_LOT_SORT, lotDate, sortLots, type ClosedLot, type ClosedRow } from '../app/closed-trader';
import { qty, sharePrice, tone, usd } from '../app/format';
import { t } from '../app/i18n';
import { CloseIcon } from './icons';
import { NoMatch, TypedHead, type HeadColumn } from './TypedHead';
import { useTypedTable } from './useTypedTable';
import { useMemoWords } from './memoWords';

// The nested "Lots" table of a Closed row (Trader+): Date Sold, Date Acquired, Quantity, $ Cost, $ Proceeds, $ Short-term
// G/L, $ Long-term G/L, Avg Cost, Avg Proceeds, Fill Price. Drawn with the typed head of every other table (owner 2026-12-19: "use our
// design for table and columns filters/sorting inside each of these sold positions"): a click sorts, a filter box sits
// under each name; Date Sold newest first to begin with. A close X on its title shuts it. Every lot shows ("we must see all
// records if we have expanded a position"): no box of its own to scroll, the table of Closed scrolls
const num = 'num px-2 py-0.5 text-right whitespace-nowrap';
const Gl = ({ v }: { v: number }) => <td className={`${num} ${tone(v)}`}>{usd(v)}</td>;
const gain = (l: ClosedLot, term: 'short' | 'long'): number => (l.term === term ? l.gain : 0);
const orNull = (v: number | null): string => (v === null ? '' : usd(v));
const COLS = (): (TypedColumn<ClosedLot> & HeadColumn)[] => rightCols(['quantity', 'cost', 'proceeds', 'shortTerm', 'longTerm', 'avgCost', 'avgProceeds', 'fillPrice'], [
  { key: 'sold', label: t('Date Sold'), hint: t('The day the shares were sold'), text: (l) => lotDate(l.sold), type: 'date' },
  { key: 'acquired', label: t('Date Acquired'), hint: t('The day the shares were bought'), text: (l) => lotDate(l.acquired), type: 'date' },
  { key: 'quantity', label: t('Quantity'), hint: t('The shares of the lot'), text: (l) => qty(l.quantity), value: (l) => l.quantity },
  { key: 'cost', label: t('$ Cost'), hint: t('What the shares of the lot cost'), text: (l) => usd(l.cost), value: (l) => l.cost },
  { key: 'proceeds', label: t('$ Proceeds'), hint: t('What the shares of the lot brought'), text: (l) => usd(l.proceeds), value: (l) => l.proceeds },
  { key: 'shortTerm', label: t('$ Short-term G/L'), hint: t('Gain or loss of the lot when held a year or less'), text: (l) => usd(gain(l, 'short')), value: (l) => gain(l, 'short') },
  { key: 'longTerm', label: t('$ Long-term G/L'), hint: t('Gain or loss of the lot when held more than a year'), text: (l) => usd(gain(l, 'long')), value: (l) => gain(l, 'long') },
  { key: 'avgCost', label: t('Avg Cost'), hint: t('Per share: the price you bought one share of the lot for'), text: (l) => orNull(l.costPerShare), value: (l) => l.costPerShare },
  { key: 'avgProceeds', label: t('Avg Proceeds'), hint: t('Per share: the price you sold one share of the lot for'), text: (l) => orNull(l.proceedsPerShare), value: (l) => l.proceedsPerShare },
  { key: 'fillPrice', label: t('Fill Price'), hint: t('Per share: the price Fidelity filled the sale at, from its history of transactions. Several sales: the average by shares. Avg Proceeds is near it: worked out from money rounded to the cent'), text: (l) => (l.fillPrice === null ? '' : sharePrice(l.fillPrice)), value: (l) => l.fillPrice },
]);
export function ClosedLots({ row, onClose }: { row: ClosedRow; onClose: () => void }) {
  const cols = useMemoWords(COLS, []);
  const ordered = useMemo(() => sortLots(row.lots, DEFAULT_LOT_SORT), [row.lots]); // the order to begin with: Date Sold newest first, the acquired day breaks a tie
  const table = useTypedTable(cols, ordered, { key: 'sold', dir: -1 });
  return (
    <div className="py-1" data-closed-lots>
      <div className="flex items-center justify-between px-2 text-xs font-medium">
        <span>{t('Lots')}</span>
        <button type="button" className="h-4 w-4 text-muted hover:text-slate-900 dark:hover:text-white" title={t('Close')} aria-label={t('Close')} onClick={onClose} data-lots-close><CloseIcon /></button>
      </div>
      <table className="pin-first w-full whitespace-nowrap text-xs">
        <TypedHead cols={cols} control={table.control} className="bg-surface text-xs text-muted" th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[5.5rem] px-2 pb-2 font-normal" />
        <tbody>
          {table.rows.map((l, i) => (
            <tr key={i} data-realized-lot>
              <td className="num px-2 py-0.5 whitespace-nowrap">{lotDate(l.sold)}</td><td className="num px-2 py-0.5 whitespace-nowrap">{lotDate(l.acquired)}</td>
              <td className={num}>{qty(l.quantity)}</td><td className={num}>{usd(l.cost)}</td><td className={num}>{usd(l.proceeds)}</td>
              <Gl v={gain(l, 'short')} /><Gl v={gain(l, 'long')} />
              <td className={num}>{usd(l.costPerShare)}</td><td className={num}>{usd(l.proceedsPerShare)}</td><td className={num}>{sharePrice(l.fillPrice)}</td>
            </tr>
          ))}
          {table.rows.length === 0 && <tr><NoMatch span={cols.length} /></tr>}
        </tbody>
      </table>
    </div>
  );
}
