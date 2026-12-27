/// <reference lib="esnext" />
// The tickers sold out on the last trading day (owner 2026-12-27: Positions, Last trading day, also show what was fully
// sold, with the position as it was before the sale). No copy of a position from before its sale is stored (the next read
// of Fidelity drops it), so a row is rebuilt: the shares sold that day, their cost basis and the name from the closed
// lots, the price from the stored daily closes: the close before the day of the sale, never the sale day's own or the
// sale price. Value is those shares at that close, Total gain is value minus cost. What is not known stays empty (today's
// gain, the share of the account and the rest). Framework-free
import { closeOn, closeSymbol, type ClosesStore } from './closes';
import { addDays } from './dates';
import type { Position } from './model';
import type { RealizedStore } from './realized';
import { tradedIn } from './trades-today';
import type { Txn } from './transactions';

// shares are read with three decimals
const SHARES_EPS = 0.001;

type Known = Pick<Position, 'costBasisTotal' | 'costBasisPerShare' | 'lastPrice' | 'currentValue' | 'totalGl' | 'totalGlPct' | 'fields'>;
/** the money columns of a sold row, each only when what it is worked out from is known; the percent in percent units, as Fidelity's */
function moneyFields(cost: number | undefined, value: number | undefined, price: number | undefined, quantity: number): Known {
  const out: Known = { fields: {} };
  if (price !== undefined) out.lastPrice = price;
  if (value !== undefined) out.currentValue = value;
  if (cost === undefined) return out;
  out.costBasisTotal = cost;
  out.costBasisPerShare = cost / quantity;
  out.fields.cost_basis_per_share = cost / quantity;
  if (value === undefined) return out;
  out.totalGl = value - cost;
  if (cost > 0) out.totalGlPct = ((value - cost) / cost) * 100;
  return out;
}

/** the closed lots of one account and ticker sold inside the window: their shares, their cost and Fidelity's name */
function lotsSold(store: RealizedStore | null, account: string, symbol: string, win: { from: string; to: string }): { quantity: number; cost: number; description: string } {
  const out = { quantity: 0, cost: 0, description: '' };
  for (let y = Number(win.from.slice(0, 4)); y <= Number(win.to.slice(0, 4)); y += 1) {
    store?.years[String(y)]?.[account]?.positions.forEach((p) => {
      if (closeSymbol(p.symbol) !== symbol) return;
      out.description ||= p.description;
      p.lots?.forEach((l) => { if (l.sold >= win.from && l.sold <= win.to) { out.quantity += l.quantity; out.cost += l.cost; } });
    });
  }
  return out;
}

/**
 * One row per account and ticker with a sale in the window and no share left in Positions. Shares bought the same day
 * and not yet in Positions (more bought than sold) is no sale of everything. The cost basis is filled only when the lots
 * read so far add up to the shares sold
 */
export function soldOut(txns: readonly Txn[], win: { from: string; to: string }, positions: readonly Position[], store: RealizedStore | null, closes: ClosesStore | null): Position[] {
  const held = new Set(positions.filter((p) => p.kind === 'core' || (p.kind === 'position' && p.quantity !== 0)).map((p) => `${p.account}|${closeSymbol(p.symbol)}`));
  const out: Position[] = [];
  tradedIn(txns, win).forEach((trade, key) => {
    if (held.has(key) || !(trade.sold > 0) || trade.bought - trade.sold > SHARES_EPS) return;
    const cut = key.indexOf('|');
    const account = key.slice(0, cut);
    const symbol = key.slice(cut + 1);
    const lots = lotsSold(store, account, symbol, win);
    const same = positions.find((p) => closeSymbol(p.symbol) === symbol);
    const cost = Math.abs(lots.quantity - trade.sold) < SHARES_EPS ? lots.cost : undefined;
    const price = closeOn(closes?.symbols[symbol], addDays(win.from, -1))?.close;
    out.push({
      account, kind: 'position', symbol, description: lots.description || same?.description || '', quantity: trade.sold,
      ...(same?.securityType ? { securityType: same.securityType, securitySubType: same.securitySubType } : {}),
      ...moneyFields(cost, price === undefined ? undefined : price * trade.sold, price, trade.sold),
    });
  });
  return out;
}

/**
 * The rows of a merged table: one per ticker, the shares, the cost, the value and the gain added up over the shown
 * accounts (each only when every account has one), the percent worked out again from the sums. A ticker another shown account still holds has its own merged line and gets no sold row
 */
export function mergeSold(sold: readonly Position[], positions: readonly Position[], shown: ReadonlySet<string>): (Position & { accounts: string[] })[] {
  const held = new Set(positions.filter((p) => shown.has(p.account) && p.kind !== 'pending' && p.quantity !== 0).map((p) => closeSymbol(p.symbol)));
  const bySymbol = new Map<string, Position[]>();
  sold.forEach((p) => { if (shown.has(p.account) && !held.has(p.symbol)) bySymbol.set(p.symbol, (bySymbol.get(p.symbol) ?? []).concat(p)); });
  return Array.from(bySymbol.values(), (list) => {
    const quantity = list.reduce((s, p) => s + (p.quantity ?? 0), 0);
    const all = (f: (p: Position) => number | undefined): number | undefined => (list.every((p) => f(p) !== undefined) ? list.reduce((s, p) => s + f(p)!, 0) : undefined);
    const { costBasisTotal: _cost, costBasisPerShare: _per, currentValue: _value, totalGl: _gl, totalGlPct: _pct, lastPrice, ...first } = list[0]!;
    return { ...first, quantity, accounts: list.map((p) => p.account), ...moneyFields(all((p) => p.costBasisTotal), all((p) => p.currentValue), lastPrice, quantity) };
  });
}
