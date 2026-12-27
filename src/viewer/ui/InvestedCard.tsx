/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import type { Txn } from '../../shared/transactions';
import { transactions } from '../app/data';
import { maskAccount, signedUsd, usd } from '../app/format';
import { noTxnsText } from '../app/growth';
import { t } from '../app/i18n';
import { invested, investedRows, investedTotal, moveLines, type InvestedRow, type Move } from '../app/invested';
import { setPrefs } from '../app/prefs';
import { pulseKey } from '../app/pulse';
import { shownSpans, spanBounds } from '../app/spans';
import { animate } from './animate';
import { Card } from './Card';
import { DataTable, type DataColumn } from './DataTable';
import { Empty } from './Empty';
import { CheckLine } from './HowCheck';
import { InvestedValue } from './InvestedValue';
import { MoneyMovesTable } from './MoneyMovesTable';
import { SpanPills } from './SpanPills';
import { SpanTable } from './SpanTable';
import { useMemoWords } from './memoWords';
import { usePrefs, useStore } from './useStore';
import { useTypedTable } from './useTypedTable';

// The Invested card of Fidelity Summary (owner 2026-12-11), after ADP's Contributions: the money put into each shown
// account minus what was taken out, by period; ⤢ sets it beside Fidelity's own number and lists every move

const TOTAL = 'total';
// the difference from Fidelity's own sum this small is its rounding
const SAME_USD = 1;

const COLS = (accounts: readonly Account[]): DataColumn<InvestedRow>[] => {
  const names = new Map(accounts.map((a) => [a.number, a.name]));
  const name = (r: InvestedRow) => (r.account === TOTAL ? t('Total') : names.get(r.account) ?? maskAccount(r.account));
  return [
    { key: 'account', label: t('Account'), text: name, cell: (r) => <span title={r.account === TOTAL ? undefined : maskAccount(r.account)}>{name(r)}</span> },
    { key: 'invested', main: true, label: t('Invested'), hint: t('Your own money in the account: put in minus taken out, since it opened. In brackets: how far the balance now is above (green) or below (red) it'), right: true,
      text: (r) => usd(r.invested), value: (r) => r.invested ?? undefined, cell: (r) => <InvestedValue amount={r.invested} estimated={r.estimated} pct={r.pct} /> },
    { key: 'balance', label: t('Balance'), hint: t('What the account is worth now'), right: true, text: (r) => usd(r.balance), value: (r) => r.balance },
    { key: 'fidelity', label: t("Fidelity's own"), hint: t('The same sum by Fidelity: its deposits minus its withdrawals since the account opened. -- while it is not read'), right: true, text: (r) => usd(r.fidelity), value: (r) => r.fidelity ?? undefined },
    { key: 'diff', label: t('Difference'), hint: t('Invested minus the number of Fidelity. $0.00: the two agree. Another number: look in the list below for shares moved and for rows not counted'), right: true, text: (r) => signedUsd(r.diff), value: (r) => r.diff ?? undefined },
  ];
};

function InvestedDetails({ rows, accounts, moves, suspects }: { rows: InvestedRow[]; accounts: Account[]; moves: Move[]; suspects: Txn[] }) {
  const cols = useMemoWords(() => COLS(accounts), [accounts]);
  const table = useTypedTable(cols, rows);
  const lines = useMemo(() => moveLines(moves, suspects), [moves, suspects]);
  const total = useMemo(() => ({ account: TOTAL, ...investedTotal(rows) }), [rows]);
  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto [&>*]:flex-none">
      {/* a filter leaves a part of the accounts: the total of all of them waits */}
      <DataTable name="invested-accounts" cols={cols} table={table} keyOf={(r) => r.account} total={rows.length > 1 && table.rows.length === rows.length ? total : undefined} />
      <h3 className="text-sm font-semibold">{t('Every move, the newest first')}</h3>
      <MoneyMovesTable lines={lines} accounts={accounts} />
    </div>
  );
}

/** `read`: the transactions of every shown account were read; without them a deposit would be missing from the sum */
export function InvestedCard({ ds, accounts, moves, suspects, read, today }: { ds: Dataset; accounts: Account[]; moves: Move[]; suspects: Txn[]; read: boolean; today: string }) {
  const pr = usePrefs('investedSpans');
  const txns = useStore(transactions);
  const rows = useMemo(() => investedRows(accounts, moves, ds.performance, suspects, today), [accounts, moves, ds.performance, suspects, today]);
  const spans = shownSpans(pr.investedSpans);
  const sums = useMemo(() => rows.map((r) => ({ r, by: spans.map((s) => { const [from, to] = spanBounds(s, today); return r.invested === null ? null : invested(moves, r.account, from, to); }) })), [rows, moves, spans.join(), today]);
  const all = spans.map((s) => { const [from, to] = spanBounds(s, today); return rows.some((r) => r.invested !== null) ? invested(moves, null, from, to) : null; });
  const line = (k: string, name: string, by: typeof all, hint?: string) => ({
    k, name, hint, total: k === TOTAL, values: by.map((v) => (v ? v.total : null)), cell: (v: number | null, i: number) => <InvestedValue amount={v} estimated={by[i]?.estimated ?? false} pct={null} />,
  });
  const nameOf = new Map(accounts.map((a) => [a.number, a.name]));
  const compared = rows.filter((r) => r.diff !== null);
  const same = compared.every((r) => Math.abs(r.diff!) < SAME_USD);
  return (
    <Card id="invested" title={t('Invested')} pulse={{ key: pulseKey(read, rows.map((r) => [r.account, r.invested]), all.map((v) => v?.total)), version: `${ds.builtAt}|${txns?.at ?? ''}`, site: 'fidelity' }}
      titleHint={t('Your own money in each account: what you put in minus what you took out. Example: a $500 transfer from your bank this month is $500 under MTD; a minus means you took out more than you put in. How to use: the chips choose the periods, the expand icon lists every move and compares the sum with the number of Fidelity')}
      lead={<SpanPills place="right" value={pr.investedSpans} label={t('Time spans of the card')} onChange={(v) => animate(() => setPrefs({ investedSpans: v }))} />}
      how={<>
        <p>{t('Invested = the first daily value of an account + bank transfers + IRA contributions + cash and shares moved from or to other accounts after that day; minus = taken out. Moved shares count at their closing price of the day they moved: your money in them is what they were worth when they crossed. Dividends, interest, buys, sales and fees never change it')}</p>
        <p>{t('A transfer between two shown accounts is −X on one and +X on the other, so the total nets to $0. Cost basis is another thing: what the shares held cost, reinvested dividends included')}</p>
      </>}
      expand={read ? <InvestedDetails rows={rows} accounts={accounts} moves={moves} suspects={suspects} /> : undefined}>
      {!read ? <Empty text={noTxnsText()} name="invested" /> : <>
        <SpanTable name="invested" spans={spans.map((s) => ({ k: s, name: s === 'All' ? t('All') : s }))}
          rows={sums.map(({ r, by }) => line(r.account, nameOf.get(r.account) ?? '', by, maskAccount(r.account))).concat(rows.length > 1 ? [line(TOTAL, t('Total'), all)] : [])} />
        {compared.length > 0 && <CheckLine ok={same} text={same ? t("matches Fidelity's own deposits − withdrawals of every account") : t("differs from Fidelity's own deposits − withdrawals: the column Difference in ⤢ says where")} />}
        {suspects.length > 0 && <p className="text-xs text-muted" data-invested-not-counted>{t('Rows not counted: {n} (a kind the app does not know, or shares with no closing price and no balance of that day yet), see ⤢', { n: suspects.length })}</p>}
      </>}
    </Card>
  );
}
