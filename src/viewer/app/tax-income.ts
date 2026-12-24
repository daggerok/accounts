/// <reference lib="esnext" />
import type { Account } from '../../shared/model';
import { taxable } from '../../shared/tax';
import type { Txn } from '../../shared/transactions';
import { capGainsPaid, incomeTax } from './income-tax';
import { sumUsd } from './pay-taxes';
import type { RealizedView } from './realized-view';
import { INCOME_LINES, type IncomeKey } from './taxes-page';

// The Income card of the Taxes page over a period (owner 2026-12-24): Fidelity's tax summary knows only the year so far,
// so any other period is summed from the transactions by the day paid and from the lots sold. A line that exists only as
// a yearly 1099 box is null, never zero. Pure: ui/Taxes.tsx draws it

export type PeriodIncomeKey = IncomeKey | 'unmarked'; // unmarked: dividends Fidelity's tax info does not list yet
export interface PeriodIncomeRow { key: PeriodIncomeKey; sub: boolean; total: number | null; byAccount: (number | null)[] }
export interface PeriodIncome { columns: Account[]; rows: PeriodIncomeRow[]; read: boolean }

type Lines = Partial<Record<PeriodIncomeKey, number>>;

/** `realized`: the closed positions of the same period; `realizedFrom`: the first day they are read from, null when they are not */
export function periodIncome(txns: readonly Txn[] | undefined, realized: RealizedView, realizedFrom: string | null, accounts: readonly Account[], from: string, to: string): PeriodIncome {
  const columns = accounts.filter(taxable);
  const mine = new Set(columns.map((a) => a.number));
  const rows = (txns ?? []).filter((r) => mine.has(r.account));
  const sold = from === '' ? realized.state === 'rows' || realized.state === 'empty' : realizedFrom !== null && realizedFrom <= from;
  const lines = columns.map((account): Lines => {
    const paid = incomeTax(rows, [account], from, to);
    const gains = capGainsPaid(rows, account, from, to);
    const nonQualified = sumUsd([paid.ordinary, gains.short]);
    const line = realized.taxable.lines.find((l) => l.account.number === account.number);
    return {
      ordinaryDividends: sumUsd([paid.qualified, nonQualified, paid.unmarked]), qualified: paid.qualified, nonQualified, unmarked: paid.unmarked,
      capGainDistributions: gains.long, interest: paid.interest,
      ...(sold ? { shortTerm: sumUsd([line?.shortTerm ?? 0]), longTerm: sumUsd([line?.longTerm ?? 0]) } : {}),
    };
  });
  const row = (key: PeriodIncomeKey, sub: boolean): PeriodIncomeRow => {
    const byAccount = lines.map((l) => l[key] ?? null);
    const known = byAccount.filter((v): v is number => v !== null);
    return { key, sub, total: known.length ? sumUsd(known) : null, byAccount };
  };
  const unmarked = row('unmarked', true);
  return {
    columns,
    // nothing read: no lines, a zero would look like a number
    rows: !rows.length ? [] : INCOME_LINES.flatMap((l) => {
      const r = row(l.key, !!l.sub);
      return l.key === 'nonQualified' && unmarked.byAccount.some((v) => !!v) ? [r, unmarked] : [r];
    }),
    read: rows.length > 0,
  };
}
