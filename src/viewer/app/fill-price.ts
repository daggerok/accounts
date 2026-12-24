/// <reference lib="esnext" />
// The price a closed lot was sold at (owner 2026-12-24: "which price we have filled when we sold"): the sale in the
// transactions history of the same account, ticker and day, with Fidelity's own price of a share. Avg Proceeds of the lot is
// worked out from money rounded to the cent (and less the fees), so it is only near it. Pure
import { closeSymbol } from '../../shared/closes';
import type { RealizedLot } from '../../shared/realized';
import { sideOf } from '../../shared/trades-today';
import type { Txn } from '../../shared/transactions';

interface Fill { shares: number; price: number }
/** the sales by account, ticker and day */
export type Fills = ReadonlyMap<string, readonly Fill[]>;
/** Fidelity writes a class share as `XYZ B` on the closed positions and `XYZB` in the history: letters and digits only */
const keyOf = (account: string, symbol: string, day: string): string => `${account}|${closeSymbol(symbol).replace(/[^A-Z0-9]/gi, '')}|${day}`;

export function fillsOf(rows: readonly Txn[]): Fills {
  const out = new Map<string, Fill[]>();
  rows.forEach((r) => {
    if (r.cancelled || sideOf(r) !== 'S' || !r.price || !r.qty) return;
    const key = keyOf(r.account, r.symbol, r.date);
    const fill = { shares: Math.abs(r.qty), price: r.price };
    const list = out.get(key);
    if (list) list.push(fill); else out.set(key, [fill]);
  });
  return out;
}

/** the price of a share over some sales, weighted by the shares; one price for all of them comes back as it is */
export function averagePrice(fills: readonly { shares: number; price: number }[]): number | null {
  if (!fills.length) return null;
  const first = fills[0]!.price;
  if (fills.every((f) => f.price === first)) return first;
  const shares = fills.reduce((s, f) => s + f.shares, 0);
  return shares > 0 ? fills.reduce((s, f) => s + f.shares * f.price, 0) / shares : null;
}

/**
 * The fill price of a lot. Several sales of one day at different prices: the ones whose price gives the lot's proceeds to
 * the cent (and the third decimal of the price), all of them when none does; more than one left reads as their average
 */
export function fillPrice(fills: Fills, account: string, symbol: string, lot: Pick<RealizedLot, 'sold' | 'quantity' | 'proceeds'>): number | null {
  const day = fills.get(keyOf(account, symbol, lot.sold)) ?? [];
  const fit = day.filter((f) => Math.abs(f.price * lot.quantity - lot.proceeds) <= 0.0051 + lot.quantity * 0.0005);
  return averagePrice(fit.length ? fit : day);
}
