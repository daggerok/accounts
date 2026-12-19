import { useMemo, useState } from 'react';
import { DEFAULT_LOT_SORT, lotDate, nextLotSort, sortLots, type ClosedRow, type LotSort } from '../app/closed-trader';
import { qty, tone, usd } from '../app/format';
import { t } from '../app/i18n';
import { ArrowDownIcon, ArrowUpIcon, CloseIcon } from './icons';

// The nested "Lots" table of a Closed row (Trader+): Date Sold, Date Acquired, Quantity, $ Cost, $ Proceeds, $ Short-term
// G/L, $ Long-term G/L, Avg Cost, Avg Proceeds. Date Sold and Date Acquired sort (the arrow on the sorted one, Date Sold
// newest first to begin with); a close X on its head shuts it. Every lot shows (owner 2026-12-19: "we must see all records
// if we have expanded a position"): no box of its own to scroll, the table of Closed scrolls
const num = 'num px-2 py-0.5 text-right whitespace-nowrap';
const Gl = ({ v }: { v: number }) => <td className={`${num} ${tone(v)}`}>{usd(v)}</td>;

export function ClosedLots({ row, onClose }: { row: ClosedRow; onClose: () => void }) {
  const [sort, setSort] = useState<LotSort>(DEFAULT_LOT_SORT);
  const lots = useMemo(() => sortLots(row.lots, sort), [row.lots, sort]);
  const th = (by: LotSort['by'], words: string) => (
    <th className="px-2 py-1 text-left font-medium">
      <button type="button" className="inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white" onClick={() => setSort(nextLotSort(sort, by))} data-lot-sort={by} aria-sort={sort.by === by ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        {sort.by === by && <span className="h-3 w-3 text-brand" data-lot-arrow={sort.dir === 1 ? 'up' : 'down'}>{sort.dir === 1 ? <ArrowUpIcon /> : <ArrowDownIcon />}</span>}{words}
      </button>
    </th>
  );
  const r = 'px-2 py-1 text-right font-medium whitespace-nowrap';
  return (
    <div className="max-w-4xl py-1" data-closed-lots>
      <div className="flex items-center justify-between px-2 text-xs font-medium">
        <span>{t('Lots')}</span>
        <button type="button" className="h-4 w-4 text-muted hover:text-slate-900 dark:hover:text-white" title={t('Close')} aria-label={t('Close')} onClick={onClose} data-lots-close><CloseIcon /></button>
      </div>
      <div>
        <table className="w-full text-xs">
          <thead className="text-muted">
            <tr>{th('sold', t('Date Sold'))}{th('acquired', t('Date Acquired'))}
              <th className={r}>{t('Quantity')}</th><th className={r}>{t('$ Cost')}</th><th className={r}>{t('$ Proceeds')}</th><th className={r}>{t('$ Short-term G/L')}</th><th className={r}>{t('$ Long-term G/L')}</th><th className={r}>{t('Avg Cost')}</th><th className={r}>{t('Avg Proceeds')}</th></tr>
          </thead>
          <tbody>
            {lots.map((l, i) => (
              <tr key={i} data-realized-lot>
                <td className="num px-2 py-0.5 whitespace-nowrap">{lotDate(l.sold)}</td><td className="num px-2 py-0.5 whitespace-nowrap">{lotDate(l.acquired)}</td>
                <td className={num}>{qty(l.quantity)}</td><td className={num}>{usd(l.cost)}</td><td className={num}>{usd(l.proceeds)}</td>
                <Gl v={l.term === 'short' ? l.gain : 0} /><Gl v={l.term === 'long' ? l.gain : 0} />
                <td className={num}>{usd(l.costPerShare)}</td><td className={num}>{usd(l.proceedsPerShare)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
