/// <reference lib="esnext" />
// What was bought or sold today (owner 2026-12-19: Fidelity tints the rows of positions traded today, "do similar in our
// style"): from the transactions history, the pairs account + symbol with a BOT (buy) or SLD (sell) on the New York day,
// with the shares of each side and Fidelity's price of the last one. The history carries a day, not a time of day, so
// the tooltip of the chip names the day and the price. Framework-free: the Positions table tints and counts by it
import { closeSymbol } from './closes';
import type { Txn } from './transactions';

export interface DayTrade {
  bought: number; // shares bought that day, 0 when none
  sold: number; // shares sold that day (a positive number), 0 when none
  price: number | null; // Fidelity's price of the last trade of the day in the rows, null when the row has none
  last: 'B' | 'S'; // the side of that last trade
}

/** one pair: the account and the ticker without Fidelity's marks (`DEMO*`) */
export const tradeKey = (account: string, symbol: string): string => `${account}|${closeSymbol(symbol)}`;

/** the buys and sales of one New York day, by account + symbol; cancelled rows count for nothing */
export function tradedOn(rows: readonly Txn[], day: string): Map<string, DayTrade> {
  const out = new Map<string, DayTrade>();
  rows.forEach((r) => {
    if (r.cancelled || r.date !== day || (r.mnemonic !== 'BOT' && r.mnemonic !== 'SLD') || !closeSymbol(r.symbol)) return;
    const key = tradeKey(r.account, r.symbol);
    const cur = out.get(key) ?? { bought: 0, sold: 0, price: null, last: 'B' as const };
    const side = r.mnemonic === 'BOT' ? 'B' : 'S';
    if (side === 'B') cur.bought += Math.abs(r.qty); else cur.sold += Math.abs(r.qty);
    cur.last = side;
    cur.price = typeof r.price === 'number' && Number.isFinite(r.price) ? r.price : cur.price;
    out.set(key, cur);
  });
  return out;
}

/** the trade of a position row: its own account, or for a merged line (`accounts`) the sum over the accounts it stands for */
export function tradeOf(map: ReadonlyMap<string, DayTrade>, p: { account: string; symbol: string; accounts?: readonly string[] }): DayTrade | null {
  if (!map.size) return null;
  const list = p.accounts && p.accounts.length ? p.accounts : [p.account];
  let sum: DayTrade | null = null;
  list.forEach((a) => {
    const one = map.get(tradeKey(a, p.symbol));
    if (!one) return;
    sum = sum ? { bought: sum.bought + one.bought, sold: sum.sold + one.sold, price: one.price ?? sum.price, last: one.last } : { ...one };
  });
  return sum;
}

/** the chips of a trade, in the order B then S: the side letter and the signed shares (`B +0.5`, `S -0.2`) */
export function tradeChips(t: DayTrade): { side: 'B' | 'S'; shares: number }[] {
  const out: { side: 'B' | 'S'; shares: number }[] = [];
  if (t.bought > 0) out.push({ side: 'B', shares: t.bought });
  if (t.sold > 0) out.push({ side: 'S', shares: -t.sold });
  return out;
}
