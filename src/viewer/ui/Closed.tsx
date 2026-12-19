/// <reference lib="esnext" />
import { memo, useMemo, useRef } from 'react';
import type { Account } from '../../shared/model';
import { realized } from '../app/data';
import { closedYears } from '../app/closed-page';
import { lang } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { realizedView } from '../app/realized-view';
import { shownYear } from '../app/taxes-page';
import { animate } from './animate';
import { ClosedHeadCard } from './ClosedHeadCard';
import { Empty } from './Empty';
import { RealizedTable } from './RealizedGains';
import { realizedEmpty } from './realized-parts';
import { useFill } from './useFill';
import { usePrefs, useStore } from './useStore';

// The Closed page (owner 2026-12-19: "similar to what we have in Fidelity Trader+ for closed positions"): the positions
// closed in the period, each with its lots, the totals under the filters. It is the table of the Realized gains card of
// Taxes (ui/RealizedGains.tsx RealizedTable, numbers from app/realized-view.ts) as a page of its own: a head card, then
// the table in a box that reaches down to the footer (ui/useFill.ts). It has its own period and year (closedPeriod,
// closedYear), so Taxes keeps its own choice; sort and filters live in the table while the page is open. No Funds and
// Stocks chips: a closed symbol is mostly no longer held, so the dataset knows its kind only for a few
export const Closed = memo(function Closed({ accounts, today }: { accounts: Account[]; today: string }) {
  useStore(lang); // the words follow the language chosen while the page is open (the page is memoised)
  const store = useStore(realized);
  const pr = usePrefs('closedPeriod', 'closedYear');
  const years = useMemo(() => closedYears(store, accounts), [store, accounts]);
  const year = shownYear(years, pr.closedYear);
  const view = useMemo(() => realizedView(store, accounts, year, pr.closedPeriod, today), [store, accounts, year, pr.closedPeriod, today]);
  const wrap = useRef<HTMLDivElement>(null);
  const { fill } = useFill(wrap, `${view.period}|${year}|${view.rows.length}`);
  const empty = realizedEmpty(view, year);
  return (
    <div className="relative flex min-h-0 flex-col" data-closed>
      <ClosedHeadCard count={view.rows.length} period={view.period} year={year} years={years} today={today}
        onPeriod={(p) => animate(() => setPrefs({ closedPeriod: p }))} onYear={(y) => animate(() => setPrefs({ closedYear: y }))} />
      <div ref={wrap} className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 px-3 dark:border-slate-700" style={{ height: fill ?? '70vh' }} data-closed-box>
        {empty ? <div className="py-3"><Empty text={empty} name="closed" /></div> : <RealizedTable view={view} />}
      </div>
    </div>
  );
});
