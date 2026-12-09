import type { ReactNode } from 'react';
import { t } from '../app/i18n';
import { usd } from '../app/format';
import type { AccountSort } from '../app/account-order';
import { CardTitle } from './CardHead';
import { GainLoss } from './GainLoss';
import { TRACK, radioKeys, segmentClass } from './Pills';

type Num = number | undefined | null;

// The Summary Accounts card as a table (owner 2026-12-08: "Account Value Daily Total", the accounts, then "Grand Total
// (7 accounts)" at the bottom; the head row was dropped 2026-12-09, owner: "remove it, not needed, overwhelming", the sort pills name the columns): AccountsTable holds the columns, AccountRow is one account or the
// grand total; AccountsHead is the column head row: the card's title and the sort options, each over its column. The columns follow the card's width, not the screen's (two Summary columns make a narrow card on a wide
// screen): from 36rem every row is a subgrid of one table, so the columns line up from row to row; narrower, the Daily and
// Total lines go under the name and the value with their names in front, so the name keeps its room
const cell = 'text-right whitespace-nowrap';
const label = 'mr-1.5 text-muted @xl:hidden';

// Wide: rows as close as the movers' rows and no lines between them; the head and the Total line set apart by a gap,
// the way the top and the bottom movers are (owner 2026-12-08: "can Account be more compact as Your top and bottom
// movers?", "only Headers and Total can be divided with bigger spacing", "in between accounts we want to see smaller
// and consistent"). Narrow: an account takes three lines, so the lines between the accounts stay
export function AccountsTable({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-x-3 @xl:gap-x-2 divide-y divide-slate-100 @xl:divide-y-0 @xl:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] dark:divide-slate-800" data-accounts-table>{children}</div>
    </div>
  );
}

/**
 * An account's name and its masked number on one line (owner 2026-12-08: "Demo ROTH IRA ***2222", then "can be changed
 * to something like this: Demo ROT.. ***2222"): when the column is too narrow the name ends in … and the number stays
 * whole; the full name and number in the tooltip
 */
export function AccountName({ name, mask, hint }: { name: string; mask: string; hint: string }) {
  return (
    <span className="flex min-w-0 gap-1" title={`${name} · ${hint}`}>
      <span className="truncate">{name}</span><span className="shrink-0 font-normal text-muted">{mask}</span>
    </span>
  );
}

// `side`: the beta cell, of an account or of all the shown accounts
export function AccountRow({ name, balance, todayGl, todayGlPct, totalGl, totalGlPct, side, total }: {
  name: ReactNode; balance: Num; todayGl: Num; todayGlPct: Num; totalGl: Num; totalGlPct: Num; side?: ReactNode; total?: boolean;
}) {
  const gain = `col-span-2 col-start-1 justify-self-end text-xs @xl:col-span-1 @xl:row-start-1 @xl:text-sm ${cell}`;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 py-2 @xl:gap-x-2 @xl:py-1 text-sm @xl:col-span-full @xl:grid-cols-subgrid ${total ? 'font-semibold @xl:mt-3' : ''}`} data-account-row={total ? 'total' : 'account'}>
      <div className={`col-start-1 row-start-1 min-w-0 ${total ? '' : 'font-medium'}`} data-account-name>{name}</div>
      <div className={`num col-start-2 row-start-1 ${cell}`}>{usd(balance)}</div>
      <div className={`row-start-2 @xl:col-start-3 ${gain}`} title={t("Today's gain/loss")} data-gl="day"><span className={label}>{t('Daily')}</span><GainLoss usd={todayGl} pct={todayGlPct} /></div>
      <div className={`row-start-3 @xl:col-start-4 ${gain}`} title={t('Total gain/loss')} data-gl="total"><span className={label}>{t('Total')}</span><GainLoss usd={totalGl} pct={totalGlPct} /></div>
      <div className={`col-start-3 row-span-3 row-start-1 @xl:col-start-5 @xl:row-span-1 ${cell}`} data-beta-cell>{side}</div>
    </div>
  );
}

/** the columns of the table, left to right */
export const ACCOUNT_COLUMNS = ['name', 'value', 'daily', 'total', 'beta'] as const;
export type AccountColumn = (typeof ACCOUNT_COLUMNS)[number];

// which column head shows which sort option; placement only, the order itself is app/account-order.ts sortAccounts
const COLUMN_OF: Record<AccountSort, AccountColumn> = { mine: 'name', value: 'value', todayUsd: 'daily', todayPct: 'daily', totalUsd: 'total', totalPct: 'total', beta: 'beta' };

/** the sort options grouped under the column heads they sit in, left to right, each group in the order of `items`; the
 * name column always (it carries the title), another column only with an option */
export function headColumns(items: readonly AccountSort[]): { column: AccountColumn; items: AccountSort[] }[] {
  return ACCOUNT_COLUMNS.map((column) => ({ column, items: items.filter((k) => COLUMN_OF[k] === column) })).filter((c) => c.column === 'name' || c.items.length > 0);
}

// where each head sits: the same grid places as the cells of AccountRow, so a head stands over its column at every width.
// Narrow: the title, My order, Value and β on the first line; the Daily options on the second and the Total ones on the
// third, at the right like the Daily and Total lines of every account. Wide, the value columns take what their cells
// need and the name column the rest: when that is too little for the title and My order, My order goes under the title
const HEAD_PLACE: Record<AccountColumn, string> = {
  name: 'col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1',
  value: 'col-start-2 row-start-1 justify-self-end',
  daily: 'col-span-2 col-start-1 row-start-2 justify-self-end @xl:col-span-1 @xl:col-start-3 @xl:row-start-1',
  total: 'col-span-2 col-start-1 row-start-3 justify-self-end @xl:col-span-1 @xl:col-start-4 @xl:row-start-1',
  beta: 'col-start-3 row-start-1 justify-self-end @xl:col-start-5',
};

/**
 * The head row of the Accounts table (owner 2026-12-09: "lets implement our options as table headers"): the card's title
 * at the left, then the sort options, each over the column it sorts (My order in the room between the title and Value,
 * Today's $ and % over Daily, Total $ and % over Total, β over β). Still one choice of one: one track look per column,
 * the chosen option is the raised thumb, one Tab stop and the arrows walk all the options left to right (radioKeys)
 */
export function AccountsHead({ title, items, value, label, labelOf, onChange }: { title: string; items: readonly AccountSort[]; value: AccountSort; label: string; labelOf: (v: AccountSort) => string; onChange: (v: AccountSort) => void }) {
  const columns = headColumns(items);
  const order = columns.flatMap((c) => c.items); // the radios stand in this order in the DOM
  const { stop, onKeyDown } = radioKeys(order, value, onChange);
  const track = (column: AccountColumn, keys: AccountSort[]) => keys.length > 0 && (
    <div className={`flex w-fit ${TRACK}`} data-head-column={column}>
      {keys.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={k === value} tabIndex={order.indexOf(k) === stop ? 0 : -1} onClick={() => onChange(k)} className={segmentClass(k === value)}>{labelOf(k)}</button>
      ))}
    </div>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 gap-y-1 pb-3 @xl:col-span-full @xl:grid-cols-subgrid @xl:gap-x-2" role="radiogroup" aria-label={label} onKeyDown={onKeyDown} data-accounts-head>
      {columns.map(({ column, items: keys }) => (
        <div key={column} className={HEAD_PLACE[column]}>
          {column === 'name' ? <><CardTitle title={title} className="shrink-0" /><div className="flex flex-1 justify-center">{track(column, keys)}</div></> : track(column, keys)}
        </div>
      ))}
    </div>
  );
}
