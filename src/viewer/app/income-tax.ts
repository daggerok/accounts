/// <reference lib="esnext" />
import { isIncome, isInterest, isPaidIn, payKind, type Txn } from '../../shared/transactions';
import { shelterOf } from '../../shared/tax';

/**
 * The income received in a period by how it is taxed (owner 2026-12-02: "separate off of this tax free and then
 * qualified/non qualified will be more significant ... for all sections in income plate"): what came into tax-free and
 * tax-deferred accounts first, whatever the payment; the rest is taxable: dividends Fidelity's tax info marks qualified
 * or ordinary, interest, and dividends it has not marked yet
 */
export interface IncomeTax { free: number; deferred: number; qualified: number; ordinary: number; interest: number; unmarked: number }
export function incomeTax(rows: readonly Txn[], accounts: ReadonlyArray<{ number: string; type?: string; group?: string; name?: string }>, from: string, to: string, keep: (t: Txn) => boolean = () => true): IncomeTax {
  const shelters = new Map(accounts.map((a) => [a.number, shelterOf(a)] as [string, ReturnType<typeof shelterOf>]));
  const sum: IncomeTax = { free: 0, deferred: 0, qualified: 0, ordinary: 0, interest: 0, unmarked: 0 };
  rows.forEach((t) => {
    if (!shelters.has(t.account) || t.date < from || t.date > to || !isIncome(t) || !keep(t)) return;
    const shelter = shelters.get(t.account);
    const part: keyof IncomeTax = shelter ?? (t.qualified === 'yes' ? 'qualified' : t.qualified === 'no' ? 'ordinary' : isInterest(t) ? 'interest' : 'unmarked');
    sum[part] += t.net;
  });
  (Object.keys(sum) as Array<keyof IncomeTax>).forEach((k) => { sum[k] = Math.round(sum[k] * 100) / 100; });
  return sum;
}

/** the capital gain distributions paid into an account in a period; Fidelity's words tell a short-term one, the rest are long-term */
export function capGainsPaid(rows: readonly Txn[], account: { number: string }, from: string, to: string): { long: number; short: number } {
  const sum = { long: 0, short: 0 };
  rows.forEach((t) => {
    if (t.account !== account.number || t.date < from || t.date > to || !isPaidIn(t) || payKind(t.desc) !== 'capgain') return;
    sum[/^\s*SHORT/i.test(t.desc) ? 'short' : 'long'] += t.net;
  });
  return { long: Math.round(sum.long * 100) / 100, short: Math.round(sum.short * 100) / 100 };
}

/** everything paid into the taxable accounts */
export const taxableOf = (x: IncomeTax): number => Math.round((x.qualified + x.ordinary + x.interest + x.unmarked) * 100) / 100;
/** a part as a percent of a whole; null when the whole is not positive */
export const shareOf = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

/** the lines an Income card shows: tax-free and tax-deferred only when a shown account is one, interest and not marked only when some tile has them */
export type TaxLine = 'free' | 'deferred' | 'taxable' | 'qualified' | 'ordinary' | 'interest' | 'unmarked';
export function taxLines(accounts: ReadonlyArray<{ type?: string; group?: string; name?: string }>, tiles: readonly IncomeTax[]): TaxLine[] {
  const has = (s: 'free' | 'deferred') => accounts.some((a) => shelterOf(a) === s);
  const any = (k: keyof IncomeTax) => tiles.some((x) => x[k] !== 0);
  const out: TaxLine[] = [];
  if (has('free')) out.push('free');
  if (has('deferred')) out.push('deferred');
  out.push('taxable', 'qualified', 'ordinary');
  if (any('interest')) out.push('interest');
  if (any('unmarked')) out.push('unmarked');
  return out;
}

/** the parts of Taxable, drawn under it (indented, quiet) */
export const TAX_SUB: ReadonlySet<TaxLine> = new Set<TaxLine>(['qualified', 'ordinary', 'interest', 'unmarked']);
/** the dollars of a line and its share: of Received for the top lines, of the marked dividends for Qualified and Ordinary (100% together), none for the rest */
export function taxRow(line: TaxLine, x: IncomeTax, received: number): { usd: number; share?: number | null } {
  if (line === 'taxable') return { usd: taxableOf(x), share: shareOf(taxableOf(x), received) };
  if (line === 'free' || line === 'deferred') return { usd: x[line], share: shareOf(x[line], received) };
  if (line === 'qualified' || line === 'ordinary') return { usd: x[line], share: shareOf(x[line], x.qualified + x.ordinary) };
  return { usd: x[line] };
}
