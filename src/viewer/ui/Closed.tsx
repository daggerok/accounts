/// <reference lib="esnext" />
import { memo, useMemo, useRef, useState } from 'react';
import type { Account } from '../../shared/model';
import { realized } from '../app/data';
import { asClosedFrame, closedCsv, closedFile, closedTotals, closedView, frameRange, searchClosed } from '../app/closed-trader';
import { lang, t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { animate } from './animate';
import { ClosedHeadCard } from './ClosedHeadCard';
import { ClosedTable } from './ClosedTable';
import { Empty } from './Empty';
import { SCRIPT_WITH_REALIZED } from './realized-parts';
import { Z } from './layers';
import { useFill } from './useFill';
import { usePrefs, useStore } from './useStore';

// The Closed page (owner 2026-12-19: "similar to what we have in Fidelity Trader+ for closed positions", then "like screen
// X"): a head card with the totals line, a search box, the Timeframe dropdown and Export, then the table of one row per
// account and symbol with its lots under a chevron (ui/ClosedTable.tsx), the Totals row at the bottom. The rows are the
// sums of the lots sold inside the timeframe (app/closed-trader.ts) over the accounts the navbar shows, so the account
// choice of Trader+ is the navbar's own. Its own saved timeframe (closedFrame, closedFrom, closedTo), apart from Taxes
export const Closed = memo(function Closed({ accounts, today }: { accounts: Account[]; today: string }) {
  useStore(lang); // the words follow the language chosen while the page is open (the page is memoised)
  const store = useStore(realized);
  const pr = usePrefs('closedFrame', 'closedFrom', 'closedTo');
  const frame = asClosedFrame(pr.closedFrame);
  const [query, setQuery] = useState('');
  const { from, to } = frameRange(frame, today, pr.closedFrom, pr.closedTo);
  const view = useMemo(() => closedView(store, accounts, from, to), [store, accounts, from, to]);
  const rows = useMemo(() => searchClosed(view.rows, query), [view.rows, query]);
  const totals = useMemo(() => closedTotals(rows), [rows]);
  const wrap = useRef<HTMLDivElement>(null);
  const { fill } = useFill(wrap, `${frame}|${from}|${to}|${rows.length}`);
  const empty = !store ? t('Update the script to {version} and open Fidelity Positions once', { version: SCRIPT_WITH_REALIZED })
    : rows.length ? null : view.rows.length ? t('No position matches the search')
      : view.pending ? t('Closed positions are not read yet: open Fidelity Positions once') : t('No closed positions in this timeframe');
  return (
    <div className="relative flex min-h-0 flex-col" data-closed>
      <div className={`relative ${Z.over}`}>{/* the Timeframe panel hangs over the table box below */}
      <ClosedHeadCard count={rows.length} totals={totals} query={query} onQuery={setQuery} frame={frame} from={pr.closedFrom} to={pr.closedTo} today={today}
        onFrame={(f) => animate(() => setPrefs({ closedFrame: f }))} onRange={(a, b) => animate(() => setPrefs({ closedFrame: 'custom', closedFrom: a, closedTo: b }))}
        onExport={() => saveFile(closedFile(frame, today), closedCsv(rows), 'text/csv')} />
      </div>
      <div ref={wrap} className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 px-3 dark:border-slate-700" style={{ height: fill ?? '70vh' }} data-closed-box>
        {empty ? <div className="py-3"><Empty text={empty} name="closed" /></div> : <ClosedTable rows={rows} />}
      </div>
    </div>
  );
});
