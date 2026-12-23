import { Fragment, type ReactNode } from 'react';
import { t } from '../app/i18n';
import { usd } from '../app/format';
import type { AccountSort } from '../app/account-order';
import { CardTitle } from './CardHead';
import type { GlUnit } from '../app/gain-loss-parts';
import { GainLossParts } from './GainLossParts';
import { TRACK, radioKeys, segmentClass } from './Pills';

type Num = number | undefined | null;

// The Summary Accounts card as a table (owner 2026-12-08: "Account Value Daily Total", the accounts, then "Grand Total
// (7 accounts)" at the bottom; the head row was dropped 2026-12-09, owner: "remove it, not needed, overwhelming", the sort pills name the columns): AccountsTable holds the columns, AccountRow is one account or the
// grand total; AccountsHead is the column head row: the card's title and the sort options, each over its column. The columns follow the card's width, not the screen's (two Summary columns make a narrow card on a wide
// screen): from 36rem every row is a subgrid of one table, so the columns line up from row to row; narrower, the Daily and
// Total lines go under the name and the value with their names in front, so the name keeps its room.
// Wide, the $ and the (%) of a gain are two sub-columns, each right-aligned, so both line up from row to row and the
// head's options end at the right edge of the column they sort (owner 2026-12-17: "fix allignments"); the columns have no
// gap of their own, each cell pads its left side: 8 px between columns, a space's 4 px between the $ and the (%)
const cell = 'text-right whitespace-nowrap';
const label = 'mr-1.5 text-muted @xl:hidden';

// Wide: rows as close as the movers' rows and no lines between them; the head and the Total line set apart by a gap,
// the way the top and the bottom movers are (owner 2026-12-08: "can Account be more compact as Your top and bottom
// movers?", "only Headers and Total can be divided with bigger spacing", "in between accounts we want to see smaller
// and consistent"). Narrow: an account takes three lines, so the lines between the accounts stay
export function AccountsTable({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-x-3 @xl:gap-x-0 divide-y divide-slate-100 @xl:divide-y-0 @xl:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto_auto] dark:divide-slate-800" data-accounts-table>{children}</div>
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

// `side`: the beta cell, of an account or of all the shown accounts; `dayLast`, `totalLast`: the unit each gain column
// shows last, the one the card is sorted by (app/account-order.ts glLastOf)
// `id`: what names the row for the view transition, so a sort glides the row to its new place (as the movers' rows do;
// ui/animate.ts, owner 2026-12-18: "even if its order of the same block")
export function AccountRow({ name, balance, todayGl, todayGlPct, totalGl, totalGlPct, side, total, dayLast = 'pct', totalLast = 'pct', id }: {
  name: ReactNode; balance: Num; todayGl: Num; todayGlPct: Num; totalGl: Num; totalGlPct: Num; side?: ReactNode; total?: boolean; dayLast?: GlUnit; totalLast?: GlUnit; id?: string;
}) {
  // narrow: one line under the name, its word in front; wide: the box steps aside (contents) and its two parts are cells
  const gain = 'col-span-2 col-start-1 flex items-baseline justify-self-end whitespace-nowrap text-xs @xl:contents @xl:text-sm';
  const parts = (first: string, last: string): [string, string] => [`@xl:row-start-1 @xl:pl-2 ${first}`, `pl-1 @xl:row-start-1 ${last}`];
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 py-2 @xl:gap-x-0 @xl:py-1 text-sm @xl:col-span-full @xl:grid-cols-subgrid ${total ? 'font-semibold @xl:mt-3' : ''}`} data-account-row={total ? 'total' : 'account'} style={id ? { viewTransitionName: `acct-${id.replace(/\W/g, '_')}` } as React.CSSProperties : undefined}>
      <div className={`col-start-1 row-start-1 min-w-0 ${total ? '' : 'font-medium'}`} data-account-name>{name}</div>
      <div className={`num col-start-2 row-start-1 @xl:pl-2 ${cell}`}>{usd(balance)}</div>
      <div className={`row-start-2 ${gain}`} title={t("Today's gain/loss")} data-gl="day"><span className={label}>{t('Daily')}</span><GainLossParts usd={todayGl} pct={todayGlPct} last={dayLast} classes={parts('@xl:col-start-3', '@xl:col-start-4')} /></div>
      <div className={`row-start-3 ${gain}`} title={t('Total gain/loss')} data-gl="total"><span className={label}>{t('Total')}</span><GainLossParts usd={totalGl} pct={totalGlPct} last={totalLast} classes={parts('@xl:col-start-5', '@xl:col-start-6')} /></div>
      <div className={`col-start-3 row-span-3 row-start-1 @xl:col-start-7 @xl:row-span-1 @xl:pl-2 ${cell}`} data-beta-cell>{side}</div>
    </div>
  );
}

/** the columns of the table, left to right */
export const ACCOUNT_COLUMNS = ['name', 'value', 'daily', 'total', 'beta'] as const;
export type AccountColumn = (typeof ACCOUNT_COLUMNS)[number];

// which column head shows which sort option; placement only, the order itself is app/account-order.ts sortAccounts
const COLUMN_OF: Record<AccountSort, AccountColumn> = { mine: 'name', value: 'value', todayUsd: 'daily', todayPct: 'daily', totalUsd: 'total', totalPct: 'total', beta: 'beta' };
// where a column's options stand in the wide table: over the grid columns of that column (a gain takes two, its $ and its
// (%)), their right edge on the column's right edge (owner 2026-12-17: "chip value should stay on the right side of column")
const HEAD_PLACE: Record<AccountColumn, string> = { name: '@xl:col-start-1', value: '@xl:col-start-2', daily: '@xl:col-start-3 @xl:col-span-2', total: '@xl:col-start-5 @xl:col-span-2', beta: '@xl:col-start-7' };

/** the sort options grouped under the column heads they sit in, left to right, each group in the order of `items`; the
 * name column always (it carries the title), another column only with an option */
export function headColumns(items: readonly AccountSort[]): { column: AccountColumn; items: AccountSort[] }[] {
  return ACCOUNT_COLUMNS.map((column) => ({ column, items: items.filter((k) => COLUMN_OF[k] === column) })).filter((c) => c.column === 'name' || c.items.length > 0);
}

/**
 * The head row of the Accounts table (owner 2026-12-09: "lets implement our options as table headers"): the card's title
 * at the left, My order in the middle, then the other sort options at the right in the order of the columns they sort
 * (Value, Today's $ and %, Total $ and %, β), all on the title's line as the Dividends and Income heads (owner 2026-12-10: "my order
 * should be on the same line ... and all this with My Order should be in a same line with Accounts"); they spread over
 * the width and wrap only when the card is too narrow (a phone). Still one choice of one: one track look per column,
 * the chosen option is the raised thumb, one Tab stop and the arrows walk all the options left to right (radioKeys)
 */
// `shortOf`: a shorter name of an option for a narrow card (owner 2026-12-10: "My if there are no space"); the full name
// from 38rem of the card's width, where the whole head fits on the title's line
export function AccountsHead({ title, hint, items, value, label, labelOf, shortOf, onChange }: { title: string; hint: string; items: readonly AccountSort[]; value: AccountSort; label: string; labelOf: (v: AccountSort) => string; shortOf?: (v: AccountSort) => string | undefined; onChange: (v: AccountSort) => void }) {
  const columns = headColumns(items);
  const order = columns.flatMap((c) => c.items); // the radios stand in this order in the DOM
  const { stop, onKeyDown } = radioKeys(order, value, onChange);
  const nameOf = (k: AccountSort) => {
    const short = shortOf?.(k);
    return short ? <><span className="@min-[38rem]:hidden">{short}</span><span className="hidden @min-[38rem]:inline">{labelOf(k)}</span></> : labelOf(k);
  };
  const track = (column: AccountColumn, keys: AccountSort[]) => keys.length > 0 && (
    <div className={`flex w-fit ${TRACK} ${column === 'name' ? '' : `${HEAD_PLACE[column]} @xl:ml-1 @xl:justify-self-end`}`} data-head-column={column}>
      {keys.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={k === value} tabIndex={order.indexOf(k) === stop ? 0 : -1} onClick={() => onChange(k)} aria-label={labelOf(k)} className={segmentClass(k === value)}>{nameOf(k)}</button>
      ))}
    </div>
  );
  return (
    // wide: a row of the table's grid, each option over its column; narrow: the title's line, the options wrap at its right
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3 @xl:col-span-full @xl:grid @xl:grid-cols-subgrid @xl:gap-x-0" role="radiogroup" aria-label={label} onKeyDown={onKeyDown} data-accounts-head>
      <div className={`flex grow flex-wrap items-center gap-x-3 gap-y-2 @xl:gap-x-2 ${HEAD_PLACE.name}`}>
        <CardTitle title={title} hint={hint} className="shrink-0" />
        {/* My order in the middle between the title and Value (owner 2026-12-10: "like in a middle and it would be fine"),
            wide at the right edge of the names' column (owner 2026-12-17: "My also should be aligned by right side") */}
        <div className="flex flex-1 justify-center @xl:justify-end">{track('name', columns.find((c) => c.column === 'name')?.items ?? [])}</div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 @xl:contents">
        {columns.filter((c) => c.column !== 'name').map(({ column, items: keys }) => <Fragment key={column}>{track(column, keys)}</Fragment>)}
      </div>
    </div>
  );
}
