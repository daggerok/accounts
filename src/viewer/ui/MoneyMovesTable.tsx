/// <reference lib="esnext" />
import { useMemo, useState } from 'react';
import type { Account } from '../../shared/model';
import { choicesOf } from '../../shared/choice-filter';
import type { MoveLine } from '../app/invested';
import { DASH, maskAccount, qty, signedUsd, siteDate, tone, usd } from '../app/format';
import { t } from '../app/i18n';
import { DataTable, type DataColumn } from './DataTable';
import { estimateHint } from './InvestedValue';
import { MoreRows, PAGE_ROWS } from './MoreRows';
import { useMemoWords } from './memoWords';
import { useTypedTable } from './useTypedTable';

const KIND_NAME = (): Record<MoveLine['kind'], string> => ({
  opening: t('Opening balance'), bank: t('Bank transfer'), ira: t('IRA contribution'), cash: t('Cash between accounts'), shares: t('Shares moved'), 'not-counted': t('Not counted'),
});
const KIND_HINT = (): Record<MoveLine['kind'], string> => ({
  opening: t('The first daily balance of the account: the money it started with'),
  bank: t('Money that came from your bank, or went to it (minus)'),
  ira: t('Money you put into an IRA for this year or the last'),
  cash: t('Cash that came from another account, or went to it (minus)'),
  shares: t('Shares that came from another account or broker, or went to it (minus)'),
  'not-counted': t('The app does not know this kind of row, or has neither a closing price nor a balance of that day yet, so it is not in the sum. Compare it with Activity on Fidelity'),
});
// what Fidelity gives for a row that is not counted: its dollars, its shares and its codes
const given = (l: MoveLine): string | undefined => l.row && t('Fidelity gives: {amount}, shares {shares}, code {code}', { amount: usd(l.row.net), shares: qty(l.row.qty), code: [l.row.cat, l.row.sub, l.row.mnemonic].join(' ') });

const sharesHint = (): string => t('Fidelity gives no dollars for a share transfer, so the shares are counted at their closing price of the day they moved. Example: 10 shares that closed at $50.00 count as $500.00');

const COLS = (lines: MoveLine[], accounts: readonly Account[]): DataColumn<MoveLine>[] => {
  const kind = KIND_NAME();
  const hint = KIND_HINT();
  const names = new Map(accounts.map((a) => [a.number, a.name]));
  const accountText = (l: MoveLine) => names.get(l.account) ?? maskAccount(l.account);
  const kindText = (l: MoveLine) => kind[l.kind];
  return [
    { key: 'date', label: t('Date'), hint: t('The day the money or the shares moved'), text: (l) => siteDate(l.date) },
    { key: 'account', label: t('Account'), hint: t('The account the money came into or left'), text: accountText, choices: choicesOf(lines, accountText), cell: (l) => <span title={maskAccount(l.account)}>{accountText(l)}</span> },
    { key: 'kind', label: t('Type'), hint: t('How the money came in or left. Point at a type to read what it means'), text: kindText, choices: choicesOf(lines, kindText), cell: (l) => <span title={hint[l.kind]}>{kindText(l)}</span> },
    { key: 'symbol', label: t('Symbol'), hint: t('The ticker of the shares moved; empty for money'), text: (l) => l.symbol },
    { key: 'shares', label: t('Shares'), hint: t('How many shares moved, minus = out; empty for money and for an estimate'), right: true, text: (l) => (l.qty === undefined ? '' : qty(l.qty)), value: (l) => l.qty },
    { key: 'price', label: t('Price'), hint: t('What one share counts for: its closing price on the day it moved, in the shares of that day; between two of your accounts both sides take the earlier day. Example: 10 shares at $50.00 count as $500.00'), right: true, text: (l) => (l.price === undefined ? '' : usd(l.price)), value: (l) => l.price },
    { key: 'amount', main: true, label: t('Amount'), hint: t('The dollars counted in Invested: plus is put in, minus is taken out. -- means the row is not counted'), right: true,
      text: (l) => (l.amount === null ? DASH : signedUsd(l.amount)), value: (l) => l.amount ?? undefined,
      cell: (l) => <span className={tone(l.amount)} title={l.exact ? (l.price === undefined ? given(l) : sharesHint()) : estimateHint()}>{l.exact ? '' : '≈ '}{l.amount === null ? DASH : signedUsd(l.amount)}</span> },
    { key: 'desc', label: t('Description'), hint: t("Fidelity's own words of the row"), text: (l) => l.desc },
  ];
};

/** every move behind Invested, the newest first, with the rows that are not counted (the full view of the Invested card) */
export function MoneyMovesTable({ lines, accounts }: { lines: MoveLine[]; accounts: readonly Account[] }) {
  const [limit, setLimit] = useState(PAGE_ROWS);
  const cols = useMemoWords(() => COLS(lines, accounts), [lines, accounts]);
  const table = useTypedTable(cols, lines);
  const shown = useMemo(() => table.rows.slice(0, limit), [table.rows, limit]);
  return (
    <>
      <DataTable name="money-moves" cols={cols} table={table} shown={shown} keyOf={(l) => l.id} />
      <MoreRows shown={shown.length} of={table.rows.length} onMore={() => setLimit(limit + PAGE_ROWS)} name="money-moves" />
    </>
  );
}
