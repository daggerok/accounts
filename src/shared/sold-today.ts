/// <reference lib="esnext" />
// The tickers sold out on the last trading day (owner 2026-12-27: Positions, Last trading day, also show what was fully
// sold, with the position as it was before the sale). No copy of a position from before its sale is stored anywhere (the
// next read of Fidelity drops it), so a row holds only what the history and the closed lots say: the shares sold that
// day, their cost basis and the name. Everything else stays empty. Framework-free
import { closeSymbol } from './closes';
import type { Position } from './model';
import type { RealizedStore } from './realized';
import { tradedIn } from './trades-today';
import type { Txn } from './transactions';

// shares are read with three decimals
const SHARES_EPS = 0.001;

/** the cost columns of a sold row: nothing when the cost is not known */
function costFields(cost: number | undefined, quantity: number): Pick<Position, 'costBasisTotal' | 'costBasisPerShare' | 'fields'> {
  const fields: Position['fields'] = {};
  if (cost === undefined) return { fields };
  fields.cost_basis_per_share = cost / quantity;
  return { costBasisTotal: cost, costBasisPerShare: cost / quantity, fields };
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
export function soldOut(txns: readonly Txn[], win: { from: string; to: string }, positions: readonly Position[], store: RealizedStore | null): Position[] {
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
    out.push({
      account, kind: 'position', symbol, description: lots.description || same?.description || '', quantity: trade.sold,
      ...(same?.securityType ? { securityType: same.securityType, securitySubType: same.securitySubType } : {}),
      ...costFields(cost, trade.sold),
    });
  });
  return out;
}

/**
 * The rows of a merged table: one per ticker, the shares and the cost added up over the shown accounts (the cost only
 * when every account has one). A ticker another shown account still holds has its own merged line and gets no sold row
 */
export function mergeSold(sold: readonly Position[], positions: readonly Position[], shown: ReadonlySet<string>): (Position & { accounts: string[] })[] {
  const held = new Set(positions.filter((p) => shown.has(p.account) && p.kind !== 'pending' && p.quantity !== 0).map((p) => closeSymbol(p.symbol)));
  const bySymbol = new Map<string, Position[]>();
  sold.forEach((p) => { if (shown.has(p.account) && !held.has(p.symbol)) bySymbol.set(p.symbol, (bySymbol.get(p.symbol) ?? []).concat(p)); });
  return Array.from(bySymbol.values(), (list) => {
    const quantity = list.reduce((s, p) => s + (p.quantity ?? 0), 0);
    const cost = list.every((p) => p.costBasisTotal !== undefined) ? list.reduce((s, p) => s + p.costBasisTotal!, 0) : undefined;
    const { costBasisTotal: _cost, costBasisPerShare: _per, ...first } = list[0]!;
    return { ...first, quantity, accounts: list.map((p) => p.account), ...costFields(cost, quantity) };
  });
}
