/// <reference lib="esnext" />
// DRIP: the shares or dollars to buy so the next payout buys a thousandth of a share (split from derive.ts, review TS8)
import type { Account, Position } from '../../shared/model';
import { near, securities, up } from './derive';
import { type Upcoming, regularPerPayment } from './dividends';

/** the smallest piece DRIP buys: Fidelity reinvests in fractional shares to 3 decimal places */
const DRIP_MIN = 0.001;

/**
 * DRIP and DRIP $ of the positions table (owner 2026-11-24): how many shares, or dollars at the last price, to buy so the
 * next dividend of this position buys at least 0.001 share by DRIP. Plus: buy that much; minus: the next payout already
 * buys 0.001 share or more, the number is how far above that it is. The payout is taken in whole cents rounded down and
 * the need is rounded up (to 0.001 share, to a cent), so a plus bought is always enough. null: no dividend or no price
 */
export interface Drip { shares: number; usd: number }

/** a share more than the calculation asks for (owner 2026-12-07: "for shares we have values for 0.001 share more then
 * calculated", "make sure that 100% drip will happen if price will be changed unexpectedly"; asked whether a margin on
 * the price would fit better, the owner chose this literal one): every DRIP and Min. DRIP holds it, the dollars follow */
export const DRIP_MARGIN = 0.001;

/** the DRIP threshold of a ticker: the shares whose next regular payment makes the cents that buy 0.001 share, unrounded, plus
 * DRIP_MARGIN, and the price; null: no dividend or no price */
function dripNeed(p: Position): { need: number; price: number } | null {
  const price = p.lastPrice;
  const per = regularPerPayment(p);
  if (p.kind !== 'position' || !price || price <= 0 || !per || per <= 0) return null;
  const cash = Math.ceil(DRIP_MIN * price * 100 - 1e-9) / 100; // the cents that buy 0.001 share
  return { need: cash / per + DRIP_MARGIN, price };
}

// the dollars are the shares shown at the last price, rounded up to a cent (owner 2026-12-07: "DRIP $ and DRIP columns
// must be in sync ... DRIP $ also should reflect actual dollar amount"), never the unrounded need
const toBuy = (shares: number, price: number): Drip => ({ shares, usd: up(shares * price, 100) });

export function dripGap(p: Position): Drip | null {
  const n = dripNeed(p);
  if (!n) return null;
  const gap = n.need - (p.quantity ?? 0);
  return gap > 0 ? toBuy(up(gap, 1000), n.price) : { shares: near(gap, 1000), usd: near(gap * n.price, 100) };
}

/**
 * Min. DRIP and Min. DRIP $ (owner 2026-11-25: "these values are related only to: div frequency, last price and div %, so
 * we can easily calculate minimal needed shares or Dollars amount for certain ticker to have in account for automatic
 * drip"): the fewest shares an account must hold so the next dividend buys 0.001 share, and those shares at the last
 * price. dripGap is this minus the shares held; the same in every account, whatever it holds
 */
export function dripMin(p: Position): Drip | null {
  const n = dripNeed(p);
  return n ? toBuy(up(n.need, 1000), n.price) : null;
}

/**
 * One upcoming payout split by account (owner 2026-11-24: one line per account, named, in the order of the Accounts
 * card): the account's shares of the symbol and its part of the payout
 */
export interface PayoutPart { account: Account; shares: number; payout?: number; drip: Drip | null }

/** the securities of `ps` by symbol, each list in the order of `ps`: built once for a table that splits many payouts */
export function securitiesBySymbol(ps: Position[]): Map<string, Position[]> {
  const out = new Map<string, Position[]>();
  securities(ps).forEach((p) => { const list = out.get(p.symbol); if (list) list.push(p); else out.set(p.symbol, [p]); });
  return out;
}

/** `ps`: the positions, or their securitiesBySymbol (the big Upcoming dividends table calls this for every row) */
export function payoutParts(ps: Position[] | Map<string, Position[]>, accounts: Account[], u: Upcoming): PayoutPart[] {
  const held = (ps instanceof Map ? ps.get(u.symbol) : securities(ps).filter((p) => p.symbol === u.symbol)) ?? [];
  return accounts
    .map((a) => {
      const shares = held.filter((p) => p.account === a.number).reduce((x, p) => x + (p.quantity ?? 0), 0);
      // DRIP runs per account: each account's own payout has to buy the 0.001 share
      return { account: a, shares, payout: u.dividendAmount !== undefined ? Math.round(u.dividendAmount * shares * 100) / 100 : undefined, drip: dripGap({ ...u, account: a.number, kind: 'position', quantity: shares }) };
    })
    .filter((x) => x.shares > 0);
}

/**
 * The DRIP of one symbol over its accounts, each account's own dripGap (DRIP runs per account); null when no account can
 * tell (no dividend or price), an account that cannot tell adds nothing. Two ways to add them up:
 * - 'short', the Upcoming dividends rows (owner 2026-11-24: a DRIP column there): what to buy in all the accounts still
 *   short of 0.001 share, summed; when none is short, the smallest margin (the negative closest to zero)
 * - 'all', a merged Positions line (owner 2026-11-25: "when we have merge, we want to aggregate drips similarly like we do
 *   for gains"): every account's number summed, plus and minus alike (+7 and -8 give -1)
 */
export function symbolDrip(parts: { drip: Drip | null }[], add: 'short' | 'all' = 'short'): Drip | null {
  const known = parts.map((p) => p.drip).filter((d): d is Drip => d !== null);
  if (!known.length) return null;
  const summed = add === 'all' ? known : known.filter((d) => d.shares > 0);
  if (!summed.length) return known.reduce((a, d) => (d.shares > a.shares ? d : a));
  // to 0.001 share and to a cent, as dripGap gives each; || 0: no "-0"
  return { shares: Math.round(summed.reduce((x, d) => x + d.shares, 0) * 1000) / 1000 || 0, usd: Math.round(summed.reduce((x, d) => x + d.usd, 0) * 100) / 100 || 0 };
}

/** the smallest order Fidelity takes, in dollars (owner 2026-11-25: "we cannot buy less than for 1$ in Fidelity") */
const FIDELITY_MIN_BUY_USD = 1;

/**
 * The adjusted columns (owner 2026-11-25: "calculations are the same, but show and calculate actual minimums";
 * 2026-11-27: KO, DRIP 0.01 share at $97.40 is $0.97, "we cannot buy anything for
 * less than 1$, so we must show 0.011 which will cause $1.07"): the buy of DRIP as an order Fidelity takes. Shares
 * worth under a dollar at the last price are raised to the fewest thousandths of a share worth a dollar or more, and
 * the dollars are those shares at that price, rounded up to a cent, so an order of that many dollars buys them all.
 * Nothing to buy and a minus stay as they are
 */
export function adjustedDrip(d: Drip, price: number | undefined): Drip {
  if (!(d.shares > 0) || !price || price <= 0) return d;
  const shares = d.shares * price >= FIDELITY_MIN_BUY_USD ? d.shares : up(FIDELITY_MIN_BUY_USD / price, 1000);
  // the dollars are what to type into a buy order (owner 2026-11-27: "we should paste really needed value, not less
  // than needed"): an order in dollars buys the thousandths of a share those dollars cover and no more, so the amount
  // is those shares at the last price rounded UP to a cent. $1.07 at $97.40 buys 0.010 share, $1.08 buys the 0.011
  return { shares, usd: Math.max(FIDELITY_MIN_BUY_USD, up(shares * price, 100)) };
}

/** Adj. DRIP of a Positions row: a merged line carries its own (each account's order adjusted, then added up: every
 * account buys on its own), a row of one account adjusts its DRIP */
export const rowDripAdj = (p: Position & { drip?: Drip | null; dripAdj?: Drip | null }): Drip | null => {
  if (p.dripAdj !== undefined) return p.dripAdj;
  const d = rowDrip(p);
  return d ? adjustedDrip(d, p.lastPrice) : null;
};

/** Adj. DRIP $: the dollars of that order */
export const rowDripAdjUsd = (p: Position & { drip?: Drip | null; dripAdj?: Drip | null }): number | null => rowDripAdj(p)?.usd ?? null;

/** Adj. min. DRIP (owner 2026-11-27): Min. DRIP as an order Fidelity takes, what to buy from nothing: the threshold,
 * but never shares worth under a dollar */
export const dripMinAdj = (p: Position): Drip | null => { const d = dripMin(p); return d ? adjustedDrip(d, p.lastPrice) : null; };

/** Adj. min. DRIP $: the dollars of that order */
export const dripMinAdjUsd = (p: Position): number | null => dripMinAdj(p)?.usd ?? null;

/** the DRIP of a Positions row: a merged line carries its own (symbolDrip 'all' over its accounts, app/merge.ts), a row
 * of one account works it out (dripGap) */
export const rowDrip = (p: Position & { drip?: Drip | null }): Drip | null => (p.drip !== undefined ? p.drip : dripGap(p));

/** the dollars to buy so every listed dividend reinvests: the plus DRIP $ of the rows summed */
export const dripToBuy = (drips: (Drip | null)[]): number => Math.round(drips.reduce((x, d) => x + (d && d.usd > 0 ? d.usd : 0), 0) * 100) / 100;
