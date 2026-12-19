import { useState } from 'react';
import { closedTotals, type ClosedRow } from '../app/closed-trader';
import { qty, tone, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { ClosedLots } from './ClosedLots';
import { useStore } from './useStore';

// The table of Closed in the order of Trader+ Closed Positions: Symbol (a chevron opens the lots, several may stay open),
// Description, Quantity, $ Cost, $ Proceeds, $ Short-term G/L, $ Long-term G/L, $ Total G/L, Avg Cost, Avg Proceeds, Account
// (name and the tail); positive green, negative red, zero in the normal text; the Totals row stays at the bottom while the
// rows scroll. "Last" (the last price) is left out: the store of closed positions has no price. It only draws
const num = 'num px-2 py-1 text-right whitespace-nowrap';
const Gl = ({ v, bold = false }: { v: number; bold?: boolean }) => <td className={`${num} ${tone(v)} ${bold ? 'font-medium' : ''}`}>{usd(v)}</td>;
const HEAD = (): [string, boolean][] => [[t('Symbol'), false], [t('Description'), false], [t('Quantity'), true], [t('$ Cost'), true], [t('$ Proceeds'), true], [t('$ Short-term G/L'), true], [t('$ Long-term G/L'), true], [t('$ Total G/L'), true], [t('Avg Cost'), true], [t('Avg Proceeds'), true], [t('Account'), false]];

export function ClosedTable({ rows }: { rows: ClosedRow[] }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const flip = (key: string): void => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const sums = closedTotals(rows);
  useStore(lang); // the head names follow the language chosen while the page is open
  const head = HEAD();
  return (
    <div className="scrollbar-hidden min-h-0 flex-1 overflow-auto" data-zoom-table>
      <table className="w-full whitespace-nowrap text-sm" data-closed-table>
        <thead className="sticky top-0 z-10 bg-surface text-xs text-muted">
          <tr>{head.map(([w, right]) => <th key={w} className={`px-2 py-1.5 font-medium ${right ? 'text-right' : 'text-left'}`}>{w}</th>)}</tr>
        </thead>
        {rows.map((r) => {
          const isOpen = open.has(r.key);
          return (
            <tbody key={r.key} data-row-key={r.key} className="border-t border-slate-100 dark:border-slate-800">
              <tr className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50" onClick={() => flip(r.key)} data-realized-row={r.symbol}>
                <td className="px-2 py-1">
                  <button type="button" aria-expanded={isOpen} aria-label={r.symbol} className="mr-1 inline-block w-3 text-xs text-muted outline-none keys-focus:text-brand" onMouseDown={(e) => e.preventDefault()}>{isOpen ? '▾' : '▸'}</button>
                  <span className="font-medium">{r.symbol}</span>
                </td>
                <td className="px-2 py-1">{r.description}</td>
                <td className={num}>{qty(r.quantity)}</td><td className={num}>{usd(r.cost)}</td><td className={num}>{usd(r.proceeds)}</td>
                <Gl v={r.shortTerm} /><Gl v={r.longTerm} /><Gl v={r.total} />
                <td className={num}>{usd(r.avgCost)}</td><td className={num}>{usd(r.avgProceeds)}</td>
                <td className="px-2 py-1">{r.account.name} *{r.account.number.slice(-4)}</td>
              </tr>
              {isOpen && <tr><td colSpan={head.length} className="px-2"><ClosedLots row={r} onClose={() => flip(r.key)} /></td></tr>}
            </tbody>
          );
        })}
        <tfoot className="sticky bottom-0 z-10 border-t border-slate-300 bg-surface font-medium dark:border-slate-600" data-closed-totals>
          <tr>
            <td className="px-2 py-1.5">{t('Totals')}</td><td /><td />
            <td className={num}>{usd(sums.cost)}</td><td className={num}>{usd(sums.proceeds)}</td>
            <Gl v={sums.shortTerm} bold /><Gl v={sums.longTerm} bold /><Gl v={sums.total} bold /><td /><td /><td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
