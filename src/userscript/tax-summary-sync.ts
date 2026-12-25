/// <reference lib="esnext" />
// One run of Fidelity's Tax Info YTD summary (shared/tax-summary.ts): the years that still change first, each of them must
// answer; then the past years ADP has pay statements of, once each. A past year that fails is asked again with the next
// run and never stops the others; one Fidelity names no account of is marked, never stored as zeros. READ ONLY: the one
// allowlisted POST (history-sync.ts)
import { TAX_SUMMARY_URL, parseTaxSummary, pastTaxYears, taxSummaryRequest, taxYearsToRead, withTaxYear, type TaxSummary, type TaxYearsAsked } from '../shared/tax-summary';
import type { Post } from './history-sync';

/** `years`: read now, oldest first; `failed`: the past years to try again; `n`: the most accounts one answer named */
export interface TaxSummaryRun { summary: TaxSummary | undefined; years: number[]; failed: number[]; asked: TaxYearsAsked; n: number }

export async function readTaxSummary(have: TaxSummary | undefined, accounts: ReadonlyArray<{ number: string }>, payYears: readonly string[], askedBefore: TaxYearsAsked, today: string, post: Post): Promise<TaxSummaryRun> {
  const run: TaxSummaryRun = { summary: have, years: [], failed: [], asked: { ...askedBefore }, n: 0 };
  const read = async (year: number) => parseTaxSummary(await post(TAX_SUMMARY_URL, taxSummaryRequest(accounts, year)));
  const take = (year: number, fresh: ReturnType<typeof parseTaxSummary>): void => {
    run.summary = withTaxYear(run.summary, fresh.year || String(year), fresh.accounts);
    run.years.push(year);
    run.n = Math.max(run.n, Object.keys(fresh.accounts).length);
  };
  for (const year of taxYearsToRead(today)) {
    const fresh = await read(year);
    if (!Object.keys(fresh.accounts).length) throw new Error(`the answer of ${year} named no account`);
    take(year, fresh);
  }
  for (const year of pastTaxYears(today, payYears, have, askedBefore, accounts)) {
    try {
      const fresh = await read(year);
      // an answer of another year says nothing about this one
      const named = !fresh.year || fresh.year === String(year) ? fresh.accounts : {};
      const silent = accounts.map((a) => a.number).filter((n) => !named[n]);
      if (silent.length) run.asked[year] = Array.from(new Set((run.asked[year] ?? []).concat(silent)));
      if (Object.keys(named).length) take(year, { ...fresh, accounts: named });
    } catch { run.failed.push(year); }
  }
  run.years.sort((a, b) => a - b);
  return run;
}
