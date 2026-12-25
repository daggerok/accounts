import { useState } from 'react';
import { rightCols } from '../app/head-align';
import { choicesOf } from '../../shared/choice-filter';
import type { TypedColumn } from '../../shared/typed-columns';
import type { ClosedRow, ClosedTotals } from '../app/closed-trader';
import { DASH, qty, sharePrice, signedPct, tone, usd } from '../app/format';
import { t } from '../app/i18n';
import { ClosedLots } from './ClosedLots';
import { NoMatch, TypedHead, type HeadColumn, type TableControl } from './TypedHead';
import { ZOOM_HEAD } from './ZoomTable';
import { TickerText } from './TickerText';
import { watchScrollFade } from '../app/scroll-fade';

// The table of Closed in the order of Trader+ Closed Positions, drawn like the other tables of the app (owner 2026-12-19:
// "why did you do a different ux ui style for Closed"): the typed head of Positions and Interest (sort by a click, a
// filter box under every name, the quick lists of Account), the same row height and dividers. Symbol (a chevron opens the
// lots, several may stay open), Description, Quantity, $ Cost, $ Proceeds, $ Short-term G/L, $ Long-term G/L, $ Total G/L, % Total G/L
// (our own, owner 2026-12-24: the one total of a rate that means something, the whole gain over the whole cost), Avg Cost, Avg Proceeds, Fill Price, Account (name and the tail); positive green, negative red, zero in the normal text; the Totals row
// follows the filters and stays at the bottom while the rows scroll. "Last" (the last price) is left out: the store of
// closed positions has no price. It only draws: the page holds the sort and the filters, its totals line and Export follow them
const num = 'num px-2 py-1.5 text-right whitespace-nowrap';
const Gl = ({ v, bold = false }: { v: number; bold?: boolean }) => <td className={`${num} ${tone(v)} ${bold ? 'font-medium' : ''}`}>{usd(v)}</td>;
const GlPercent = ({ v, bold = false }: { v: number | null; bold?: boolean }) => <td className={`${num} ${tone(v ?? 0)} ${bold ? 'font-medium' : ''}`}>{signedPct(v)}</td>;
const accountText = (r: ClosedRow): string => `${r.account.name} *${r.account.number.slice(-4)}`;
const money = (key: keyof ClosedRow & ('cost' | 'proceeds' | 'shortTerm' | 'longTerm' | 'total'), label: string, hint: string): TypedColumn<ClosedRow> & HeadColumn =>
  ({ key, label, hint, text: (r) => usd(r[key]), value: (r) => r[key] });
export const closedCols = (rows: ClosedRow[]): (TypedColumn<ClosedRow> & HeadColumn)[] => rightCols(['quantity', 'cost', 'proceeds', 'shortTerm', 'longTerm', 'total', 'totalPercent', 'avgCost', 'avgProceeds', 'fillPrice'], [
  { key: 'symbol', label: t('Symbol'), hint: t('The ticker of the closed position; the chevron opens its lots'), text: (r) => r.symbol },
  { key: 'description', label: t('Description'), hint: t('The name of the security'), text: (r) => r.description },
  { key: 'quantity', label: t('Quantity'), hint: t('The shares sold inside the timeframe'), text: (r) => qty(r.quantity), value: (r) => r.quantity },
  money('cost', t('$ Cost'), t('What you paid for all the shares sold')),
  money('proceeds', t('$ Proceeds'), t('The money all the shares sold brought: your cost plus the gain or loss')),
  money('shortTerm', t('$ Short-term G/L'), t('Gain or loss of the lots held a year or less')),
  money('longTerm', t('$ Long-term G/L'), t('Gain or loss of the lots held more than a year')),
  money('total', t('$ Total G/L'), t('Short-term and long-term together')),
  { key: 'totalPercent', label: t('% Total G/L'), hint: t('The total gain or loss in percent of the cost. In Totals: the whole gain over the whole cost'), text: (r) => signedPct(r.totalPercent), value: (r) => r.totalPercent },
  { key: 'avgCost', label: t('Avg Cost'), hint: t('Per share: the average price you bought one share for ($ Cost / Quantity)'), text: (r) => (r.avgCost === null ? DASH : usd(r.avgCost)), value: (r) => r.avgCost },
  { key: 'avgProceeds', label: t('Avg Proceeds'), hint: t('Per share: the average price you sold one share for ($ Proceeds / Quantity). Minus Avg Cost it is the gain on one share'), text: (r) => (r.avgProceeds === null ? DASH : usd(r.avgProceeds)), value: (r) => r.avgProceeds },
  { key: 'fillPrice', label: t('Fill Price'), hint: t('Per share: the price Fidelity filled the sale at, from its history of transactions. Several sales: the average by shares. Avg Proceeds is near it: worked out from money rounded to the cent'), text: (r) => sharePrice(r.fillPrice), value: (r) => r.fillPrice },
  { key: 'account', label: t('Account'), hint: t('The account the position was closed in, with the end of its number'), text: accountText, choices: choicesOf(rows, accountText) },
]);
export function ClosedTable({ cols, table, sums }: { cols: ReturnType<typeof closedCols>; table: { rows: ClosedRow[]; control: TableControl }; sums: ClosedTotals }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const flip = (key: string): void => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  return (
    <div ref={watchScrollFade} className="scroll-fade scrollbar-hidden -mx-2 min-h-0 flex-1 overflow-auto" data-zoom-table>
      <table className="w-full whitespace-nowrap text-sm" data-closed-table>
        <TypedHead cols={cols} control={table.control} className={`${ZOOM_HEAD} sticky top-0 z-10`} th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[6.5rem] px-2 pb-2 font-normal" />
        {table.rows.map((r) => {
          const isOpen = open.has(r.key);
          return (
            <tbody key={r.key} data-row-key={r.key} className="border-t border-slate-100 dark:border-slate-800">
              <tr className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50" onClick={() => flip(r.key)} data-realized-row={r.symbol}>
                <td className="px-2 py-1.5">
                  <button type="button" aria-expanded={isOpen} aria-label={r.symbol} className="mr-1 inline-block w-3 text-xs text-muted outline-none keys-focus:text-brand" onMouseDown={(e) => e.preventDefault()}>{isOpen ? '▾' : '▸'}</button>
                  <span className="font-semibold"><TickerText symbol={r.symbol} /></span>
                </td>
                <td className="px-2 py-1.5">{r.description}</td>
                <td className={num}>{qty(r.quantity)}</td><td className={num}>{usd(r.cost)}</td><td className={num}>{usd(r.proceeds)}</td>
                <Gl v={r.shortTerm} /><Gl v={r.longTerm} /><Gl v={r.total} /><GlPercent v={r.totalPercent} />
                <td className={num}>{usd(r.avgCost)}</td><td className={num}>{usd(r.avgProceeds)}</td><td className={num}>{sharePrice(r.fillPrice)}</td>
                <td className="px-2 py-1.5">{accountText(r)}</td>
              </tr>
              {isOpen && <tr><td colSpan={cols.length} className="px-2"><ClosedLots row={r} onClose={() => flip(r.key)} /></td></tr>}
            </tbody>
          );
        })}
        {table.rows.length === 0 && <tbody><tr><NoMatch span={cols.length} /></tr></tbody>}
        <tfoot className="sticky bottom-0 z-10 border-t border-slate-300 bg-surface font-medium dark:border-slate-600" data-closed-totals>
          <tr>
            <td className="px-2 py-1.5">{t('Totals')}</td><td /><td />
            <td className={num}>{usd(sums.cost)}</td><td className={num}>{usd(sums.proceeds)}</td>
            <Gl v={sums.shortTerm} bold /><Gl v={sums.longTerm} bold /><Gl v={sums.total} bold /><GlPercent v={sums.totalPercent} bold /><td /><td /><td /><td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
