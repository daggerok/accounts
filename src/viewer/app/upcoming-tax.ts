/// <reference lib="esnext" />
import type { Account, Position } from '../../shared/model';
import { shelterOf } from '../../shared/tax';
import { payoutParts } from './drip';
import { type Upcoming } from './dividends';
import type { TaxSide } from './pair';

/**
 * The upcoming payouts by how they will be taxed (owner 2026-12-02: a second line under Total, "Tax-free / Qualified /
 * Ordinary" and their dollars; a part with nothing in it is left out, "if there were no Qualified ... then Tax-free
 * / Ordinary"). Each account's own share of a payout: tax-free or tax-deferred by the account; in a taxable account
 * qualified or ordinary by the ticker (Fidelity's marks, else the estimate, app/qualified.ts taxSide), unknown when
 * there is nothing to tell
 */
// the paid side adds Interest and Undefined (app/paid-dividends.ts), in this order
export type UpcomingPart = 'free' | 'deferred' | 'qualified' | 'ordinary' | 'interest' | 'unmarked' | 'unknown';
const UPCOMING_PARTS: readonly UpcomingPart[] = ['free', 'deferred', 'qualified', 'ordinary', 'unknown'];
export function upcomingTax(divs: readonly Upcoming[], ps: Position[] | Map<string, Position[]>, accounts: Account[], sideOf: (u: Upcoming) => TaxSide | null): Array<{ part: UpcomingPart; usd: number }> {
  const sum: Record<UpcomingPart, number> = { free: 0, deferred: 0, qualified: 0, ordinary: 0, interest: 0, unmarked: 0, unknown: 0 };
  divs.forEach((u) => {
    const side = sideOf(u);
    payoutParts(ps, accounts, u).forEach((p) => {
      if (p.payout === undefined) return;
      const part: UpcomingPart = shelterOf(p.account) ?? side ?? 'unknown';
      sum[part] += p.payout;
    });
  });
  return UPCOMING_PARTS.map((part) => ({ part, usd: Math.round(sum[part] * 100) / 100 })).filter((x) => x.usd !== 0);
}

/** the words of a part, as the tax tags say them */
export const PART_WORDS: Record<UpcomingPart, string> = { free: 'Tax-free', deferred: 'Tax-deferred', qualified: 'Qualified', ordinary: 'Ordinary', interest: 'Interest', unmarked: 'Undefined', unknown: 'No data' };
