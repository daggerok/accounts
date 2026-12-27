/// <reference lib="esnext" />
import { MARKET_CAP_RANGES } from '../../shared/named-ranges';
import { parseCellValue } from '../../shared/filter-engine';
import type { TypedColumn } from '../../shared/typed-columns';
import { bigUsd, capMoney } from '../app/format';
import { t } from '../app/i18n';
import type { WatchRow } from '../app/watchlist';
import { QualifiedTag } from './QualifiedTag';
import { TickerButton } from './TickerButton';
import { NoMatch, TypedHead, type HeadColumn } from './TypedHead';
import type { SymbolTaxTag } from './useSymbolTax';
import { RowCells } from './RowCells';
import { usePhoneOrder } from './usePhoneOrder';
import { watchScrollFade } from '../app/scroll-fade';
import { useTypedTable } from './useTypedTable';
import { ZOOM_HEAD } from './ZoomTable';
import { useMemoWords } from './memoWords';

// The Watchlist table drawn like Positions, Closed and Interest (owner 2026-12-19: "watchlist page table must be implemented
// in exactly same way like all our other tables implemented, with filters inputs and so on"): the typed head (sort by a click,
// a filter box under every name, the quick lists), the same row height and dividers. The rows come in the watchlist's own
// order, the largest market cap first, until a column is clicked. It only draws
export interface WatchView { row: WatchRow; tax: SymbolTaxTag | null }
type Col = TypedColumn<WatchView> & HeadColumn;

const TYPE = (): Record<WatchRow['kind'], string> => ({ etf: t('ETF'), stock: t('Stock'), other: t('Other') });
const COLS = (): Col[] => {
  const type = TYPE();
  return [
    { key: 'symbol', label: t('Symbol'), hint: t('The ticker; a click opens its window'), text: (v) => v.row.symbol },
    { key: 'name', label: t('Name'), hint: t('The name of the security'), text: (v) => v.row.name },
    { key: 'marketCap', label: t('Market cap'), hint: t('Market capitalization, from Fidelity; empty when it gives none, often for funds'), text: (v) => (v.row.marketCap !== undefined ? bigUsd(v.row.marketCap) : capMoney(v.row.marketCapText)), value: (v) => v.row.marketCap ?? parseCellValue(capMoney(v.row.marketCapText), 'currency'), namedRanges: MARKET_CAP_RANGES, right: true, main: true },
    { key: 'dividends', label: t('Dividends'), hint: t('How the dividends of the ticker are taxed'), text: (v) => v.tax?.text ?? '' },
    { key: 'type', label: t('Type'), hint: t('ETF, stock or other, by the security type of Fidelity'), text: (v) => type[v.row.kind], allowed: ['string'] },
    { key: 'accounts', label: t('Accounts'), hint: t('The shown accounts that hold the ticker'), text: (v) => v.row.accounts.join(', ') },
  ];
};

export function WatchlistTable({ rows, onShown }: { rows: WatchView[]; onShown?: (rows: WatchView[]) => void }) {
  const cols = useMemoWords(() => COLS(), []);
  const table = useTypedTable(cols, rows, null, undefined, onShown);
  const shown = usePhoneOrder(cols);
  const type = TYPE();
  return (
    <div ref={watchScrollFade} className="scroll-fade -mx-2 overflow-x-auto">
      <table className="pin-first w-full whitespace-nowrap text-sm" data-watchlist>
        <TypedHead cols={shown} control={table.control} className={ZOOM_HEAD} th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[6.5rem] px-2 pb-2 font-normal" />
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {table.rows.map(({ row: r, tax }) => (
            <tr key={r.symbol} className="[&>td]:px-2 [&>td]:py-1.5">
              <RowCells cols={shown} cells={{
                symbol: <td className="font-semibold"><TickerButton symbol={r.symbol} /></td>,
                name: <td className="max-w-[24rem] truncate text-slate-600 dark:text-slate-300" title={r.name}>{r.name}</td>,
                marketCap: <td className="num text-right">{r.marketCapText ?? ''}</td>,
                dividends: <td>{tax ? <QualifiedTag {...tax} /> : ''}</td>,
                type: <td>{type[r.kind]}</td>,
                accounts: <td className="text-slate-600 dark:text-slate-300">{r.accounts.join(', ')}</td>,
              }} />
            </tr>
          ))}
          {table.rows.length === 0 && <tr><NoMatch span={cols.length} /></tr>}
        </tbody>
      </table>
    </div>
  );
}
