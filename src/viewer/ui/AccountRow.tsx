import type { ReactNode } from 'react';
import { t } from '../app/i18n';
import { usd } from '../app/format';
import { GainLoss } from './GainLoss';

type Num = number | undefined | null;

// The Summary Accounts card as a table (owner 2026-12-08: "Account Value Daily Total", the accounts, then "Grand Total
// (7 accounts)" at the bottom): AccountsTable holds the columns, AccountsHead names them, AccountRow is one account or the
// grand total. The columns follow the card's width, not the screen's (two Summary columns make a narrow card on a wide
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

/** the names of the columns, only while they stand side by side */
export function AccountsHead() {
  const head = 'text-xs font-normal text-muted';
  return (
    <div className={`hidden pb-1.5 @xl:pb-4 @xl:col-span-full @xl:grid @xl:grid-cols-subgrid ${head}`} data-accounts-head>
      <div>{t('Account')}</div><div className={cell}>{t('Value')}</div>
      <div className={cell} title={t("Today's gain/loss")}>{t('Daily')}</div><div className={cell} title={t('Total gain/loss')}>{t('Total')}</div>
      <div className={cell}>β</div>
    </div>
  );
}

/**
 * An account's name and its masked number on one line (owner 2026-12-08: "Elena ROTH IRA ***0730", then "can be changed
 * to something like this: Elena ROT.. ***0730"): when the column is too narrow the name ends in … and the number stays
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
