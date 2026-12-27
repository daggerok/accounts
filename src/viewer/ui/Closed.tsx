/// <reference lib="esnext" />
import { useMemo, useRef, useState } from 'react';
import type { Account, Position } from '../../shared/model';
import { filterRows, type TypedColumn } from '../../shared/typed-columns';
import { realized, transactions } from '../app/data';
import { securityKinds } from '../app/activity';
import { isOne } from '../app/derive';
import { asClosedFrame, closedCsv, closedFile, closedTotals, closedView, frameRange, searchClosed, withLast, type LeftOut } from '../app/closed-trader';
import { fillsOf } from '../app/fill-price';
import { lang, t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { animate } from './animate';
import { ClosedHeadCard } from './ClosedHeadCard';
import { ClosedTable, closedCols } from './ClosedTable';
import { Empty } from './Empty';
import { SCRIPT_WITH_REALIZED } from './realized-parts';
import { Z } from './layers';
import { useFill } from './useFill';
import { useTypedTable } from './useTypedTable';
import { usePrefs, useStore } from './useStore';
import { memoWords, useMemoWords } from './memoWords';

/** the columns a position without lots has a value for */
const LEFT_COLS = ['symbol', 'description', 'account'];

// The Closed page (owner 2026-12-19: "similar to what we have in Fidelity Trader+ for closed positions", then "like screen
// X"): a head card with the totals line, a search box, the Timeframe dropdown and Export, then the table of one row per
// account and symbol with its lots under a chevron (ui/ClosedTable.tsx), the Totals row at the bottom. The rows are the
// sums of the lots sold inside the timeframe (app/closed-trader.ts) over the accounts the navbar shows, so the account
// choice of Trader+ is the navbar's own. Its own saved timeframe (closedFrame, closedFrom, closedTo), apart from Taxes
export const Closed = memoWords(function Closed({ accounts, positions, today }: { accounts: Account[]; positions: ReadonlyArray<Position>; today: string }) {
  useStore(lang); // the words follow the language chosen while the page is open (the page is memoised)
  const store = useStore(realized);
  const txns = useStore(transactions);
  const fills = useMemo(() => fillsOf(txns?.rows ?? []), [txns]);
  const pr = usePrefs('closedFrame', 'closedFrom', 'closedTo', 'closedOf');
  const frame = asClosedFrame(pr.closedFrame);
  const [query, setQuery] = useState('');
  const { from, to } = frameRange(frame, today, pr.closedFrom, pr.closedTo);
  const view = useMemo(() => closedView(store, accounts, from, to, fills), [store, accounts, from, to, fills]);
  const kinds = useMemo(() => securityKinds(positions), [positions]);
  // Funds and Stocks (owner 2026-12-19): the kind of a symbol comes from Positions, a fully closed ticker has none and is hidden once a chip is on
  // the same choices narrow the positions that are in no row, so the note under the totals counts what these totals miss
  const [rows, leftOut] = useMemo(() => {
    const ofKind = <T extends { symbol: string }>(xs: T[]): T[] => (isOne(pr.closedOf) ? xs.filter((x) => kinds.get(x.symbol) === pr.closedOf) : xs);
    return [searchClosed(ofKind(withLast(view.rows, positions)), query), searchClosed(ofKind(view.left), query)] as const;
  }, [view, positions, kinds, pr.closedOf, query]);
  const cols = useMemoWords(() => closedCols(rows), [rows]);
  // the totals line, the count, the note and Export are of the rows on the screen: the filters under the heads and the sort too
  const table = useTypedTable(cols, rows);
  const { filters, types } = table.control;
  // a position without lots has only these columns; a filter on a number says nothing about it
  const left = useMemo(() => filterRows(leftOut, cols.filter((c) => LEFT_COLS.includes(c.key)) as unknown as TypedColumn<LeftOut>[], types, filters), [leftOut, cols, types, filters]);
  const totals = useMemo(() => closedTotals(table.rows), [table.rows]);
  const wrap = useRef<HTMLDivElement>(null);
  const { fill } = useFill(wrap, `${frame}|${from}|${to}|${rows.length}|${left.length}`);
  const empty = !store ? t('Update the script to {version} and open Fidelity Positions once', { version: SCRIPT_WITH_REALIZED })
    : rows.length ? null : view.rows.length ? t('No position matches the search or the Funds and Stocks chips')
      : view.left.some((l) => !l.noLots) ? t('Closed positions are not read yet: open Fidelity Positions once')
        : view.left.length ? t('No closed positions with lots in this timeframe') : t('No closed positions in this timeframe');
  return (
    <section className="card flex min-h-0 flex-col gap-3" data-closed>
      <div className={`relative flex flex-col gap-3 ${Z.over}`}>{/* the Timeframe panel hangs over the table box below */}
      <ClosedHeadCard count={table.rows.length} totals={totals} left={left} kind={pr.closedOf} onKind={(k) => animate(() => setPrefs({ closedOf: k }))} query={query} onQuery={setQuery} frame={frame} from={pr.closedFrom} to={pr.closedTo} today={today}
        onFrame={(f) => animate(() => setPrefs({ closedFrame: f }))} onRange={(a, b) => animate(() => setPrefs({ closedFrame: 'custom', closedFrom: a, closedTo: b }))}
        onExport={() => saveFile(closedFile(frame, today), closedCsv(table.rows, left), 'text/csv')} />
      </div>
      <div ref={wrap} className="flex min-h-0 flex-col overflow-hidden" style={{ height: fill ?? '70vh' }} data-closed-box>
        {empty ? <div className="py-3"><Empty text={empty} name="closed" /></div> : <ClosedTable cols={cols} table={table} sums={totals} />}
      </div>
    </section>
  );
});
