/// <reference lib="esnext" />
// What was bought or sold on the last trading day (owner 2026-12-19: Fidelity tints the rows of positions traded today,
// "do similar in our style"; then "should disappear on next trading day (not next day if its weekend)"): from the
// transactions history, the pairs account + symbol with a BOT (buy) or SLD (sell) in the window of the last trading day,
// with the shares of each side and Fidelity's price of the last one. The history carries a day, not a time of day, so
// the tooltip of the chip names the day and the price. Framework-free: the Positions table tints and counts by it
import { addDays } from './dates';
import { closeSymbol } from './closes';
import type { Txn } from './transactions';

export interface DayTrade {
  bought: number; // shares bought that day, 0 when none
  sold: number; // shares sold that day (a positive number), 0 when none
  price: number | null; // Fidelity's price of the last trade of the day in the rows, null when the row has none
  last: 'B' | 'S'; // the side of that last trade
  day: string; // the New York day of that last trade
}

/**
 * The window of the last trading day: from the latest weekday (Mon-Fri) on or before `today` (the New York day) up to
 * `today`. Friday's trades stay on Saturday and Sunday and drop on Monday; on Monday only Monday's count.
 * Market holidays are not handled: there is no market calendar in this repo, so a Monday holiday still opens a window
 * that starts on Monday (and shows nothing until the next trade)
 */
export function tradeWindow(today: string): { from: string; to: string } {
  let from = today;
  for (let i = 0; i < 2; i++) {
    const wd = new Date(`${from}T00:00:00Z`).getUTCDay(); // 0 Sunday, 6 Saturday
    if (wd === 0 || wd === 6) from = addDays(from, -1);
  }
  return { from, to: today };
}

/** one pair: the account and the ticker without Fidelity's marks (`DEMO*`) */
export const tradeKey = (account: string, symbol: string): string => `${account}|${closeSymbol(symbol)}`;

/**
 * The side of a trade row. Fidelity gives the mnemonic BOT or SLD on some rows and leaves it empty on others (owner's store,
 * 2026-12-18: every sale of that Friday had an empty mnemonic, category IA, sub SL, the text "YOU SOLD ..."; buys the same
 * with sub BY), so the category and sub code count too
 */
export function sideOf(r: Pick<Txn, 'mnemonic' | 'cat' | 'sub'>): 'B' | 'S' | null {
  if (r.mnemonic === 'BOT' || (!r.mnemonic && r.cat === 'IA' && r.sub === 'BY')) return 'B';
  if (r.mnemonic === 'SLD' || (!r.mnemonic && r.cat === 'IA' && r.sub === 'SL')) return 'S';
  return null;
}

/** the buys and sales dated inside the window (`tradeWindow`), by account + symbol; cancelled rows count for nothing */
export function tradedIn(rows: readonly Txn[], win: { from: string; to: string }): Map<string, DayTrade> {
  const out = new Map<string, DayTrade>();
  rows.forEach((r) => {
    const side = sideOf(r);
    if (r.cancelled || r.date < win.from || r.date > win.to || !side || !closeSymbol(r.symbol)) return;
    const key = tradeKey(r.account, r.symbol);
    const cur = out.get(key) ?? { bought: 0, sold: 0, price: null, last: 'B' as const, day: r.date };
    if (side === 'B') cur.bought += Math.abs(r.qty); else cur.sold += Math.abs(r.qty);
    cur.last = side;
    cur.day = r.date;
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
    sum = sum ? { bought: sum.bought + one.bought, sold: sum.sold + one.sold, price: one.price ?? sum.price, last: one.last, day: one.day > sum.day ? one.day : sum.day } : { ...one };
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
