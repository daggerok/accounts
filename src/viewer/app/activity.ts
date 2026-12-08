/// <reference lib="esnext" />
// The Activity page (owner 2026-11-28): what happened in the accounts, read from the transactions history the script
// keeps (shared/transactions). First the dividends and the interest. Fidelity lists a dividend and its reinvestment
// (DRIP) as two rows; here they are ONE line: what was paid, and beside it what the payment bought, or nothing when it
// was too small to buy 0.001 share. More kinds of activity (trades, transfers, contributions) come later
import { addDays, addMonths } from '../../shared/dates';
import { coversPeriod, shortestFirst } from '../../shared/history';
import { isInterest, payKind, type Txn } from '../../shared/transactions';
import type { Position } from '../../shared/model';
import { securityKind, type SecurityKind } from './derive';

// a capital gain distribution and a return of capital are lines of their own kind (FIN6), never a dividend
export type PayKind = 'dividend' | 'interest' | 'capgain' | 'roc';
/** one payment and what it bought. `amount`: the money paid; `drip`: the reinvestment of that day, or null */
export interface PayLine {
  id: string;
  account: string;
  date: string;
  symbol: string;
  name: string;
  kind: PayKind;
  amount: number | undefined;
  drip: { shares: number; usd: number; price: number | undefined } | null;
  // announced, not paid yet: Fidelity lists it as "DIV OF $0.08 PENDING REINVESTMENT" with no amount. Once it is paid
  // the next read brings the real rows instead and the line becomes a plain one
  pending: boolean;
  // qualified or not, as Fidelity's tax info of the year lists the payment (shared/tax.ts); none when it does not
  qualified?: 'yes' | 'no';
  // what was withheld from this payment (withheldOf): the foreign tax, Fidelity's "FOREIGN TAX PAID" row, and the ADR
  // fee, its "FEE CHARGED" row, of the same account and ticker
  foreignTax?: number;
  fee?: number;
}

// DV = dividend or interest (Fidelity's category), paid in (D) or spent on the reinvestment buy (W, RIN or sub RN); a
// capital gain or a return of capital is a payment too, whatever category Fidelity gives it
const isPay = (t: Txn): boolean => (t.cat === 'DV' || payKind(t.desc) !== 'dividend') && t.dir === 'D';
/** the kind of a payment line: a capital gain, a return of capital, interest or a dividend */
export const lineKind = (t: Txn): PayKind => { const k = payKind(t.desc); return k !== 'dividend' ? k : isInterest(t) ? 'interest' : 'dividend'; };
const isReinvest = (t: Txn): boolean => t.mnemonic === 'RIN' || t.sub === 'RN' || (t.cat === 'DV' && t.dir === 'W');
/** "FOREIGN TAX PAID ...": what the source country kept of a foreign dividend, Fidelity's own row (FRN, sub TX) */
export const isForeignTax = (t: Txn): boolean => (t.mnemonic === 'FRN' && t.sub === 'TX') || /^\s*FOREIGN TAX PAID\b/i.test(t.desc);
/** "FEE CHARGED ...": the depositary (ADR) fee of a ticker, taken from its dividend (FEE with the ticker) */
export const isAdrFee = (t: Txn): boolean => t.mnemonic === 'FEE' && !!t.symbol && /^\s*FEE CHARGED\b/i.test(t.desc);
/**
 * How many days before its payment Fidelity posts the foreign tax or the ADR fee (seen live 2026-12-07: the foreign tax
 * of 82 payments the same day or 1 to 5 days before, the fee of 3 payments 2 to 4 days before)
 */
export const WITHHELD_DAYS = 7;
// "DIV OF $0.08 PENDING REINVESTMENT as of 2026-11-27 EATON CORPORATION PLC (ETN) (Cash)": the amount is in the words
const PENDING = /^\s*DIV OF \$([\d,]*\.?\d+) PENDING\b/i;
const pendingAmount = (t: Txn): number | undefined => { const m = PENDING.exec(t.desc); return m ? Number(m[1]!.replace(/,/g, '')) : undefined; };

/** "DIVIDEND RECEIVED WISDOMTREE TR US QUALITY DIVID GROWTH FD (DGRW) (Cash)" -> "WISDOMTREE TR US QUALITY DIVID GROWTH FD" */
export function securityName(desc: string, symbol: string): string {
  let s = desc.replace(/^\s*((?:LONG|SHORT)[- ]?TERM CAP(?:ITAL)?\.? GAINS?|CAP(?:ITAL)?\.? GAINS?|RETURN OF CAPITAL|DIV OF \$[\d,.]+ PENDING REINVESTMENT|DIVIDEND RECEIVED|REINVESTMENT|INTEREST EARNED|INTEREST)\s+/i, '').replace(/^as of \d{4}-\d\d-\d\d\s+/i, '');
  // the tail in brackets: the account type, then the ticker
  s = s.replace(/\s*\((Cash|Margin|Short)\)\s*$/i, '');
  if (symbol) s = s.replace(new RegExp(`\\s*\\(${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`, 'i'), '');
  return s.trim();
}

const cents = (x: number): number => Math.round(x * 100) / 100;

/**
 * Gives each paid dividend what was withheld from it (owner 2026-12-07: "I just want to make sure that we are seeing data
 * which is 100% correct"; a foreign dividend that bought shares for less than it paid had its tax or its ADR fee taken,
 * not cash left): rows of one kind (`field`) of the same account and ticker, posted on the payment day or up to
 * WITHHELD_DAYS before it. First the rows whose dollars are exactly what the reinvestment did not spend (less what an
 * earlier kind took), then the nearest day; each row once
 */
export function withheldOf(lines: PayLine[], rows: Txn[], field: 'foreignTax' | 'fee'): void {
  const left = rows.slice();
  const near = (l: PayLine, t: Txn) => t.account === l.account && t.symbol === l.symbol && t.date <= l.date && t.date >= addDays(l.date, -WITHHELD_DAYS);
  const paid = lines.filter((l) => l.amount !== undefined && !l.pending && l.kind === 'dividend');
  const give = (l: PayLine, at: number) => { l[field] = cents(Math.abs(left[at]!.net)); left.splice(at, 1); };
  paid.forEach((l) => {
    if (!l.drip) return;
    const gap = Math.round((l.amount! - l.drip.usd - (l.foreignTax ?? 0) - (l.fee ?? 0)) * 100);
    const at = gap > 0 ? left.findIndex((t) => near(l, t) && Math.round(Math.abs(t.net) * 100) === gap) : -1;
    if (at >= 0) give(l, at);
  });
  paid.forEach((l) => {
    if (l[field] !== undefined) return;
    let best = -1;
    left.forEach((t, i) => { if (near(l, t) && (best < 0 || t.date > left[best]!.date)) best = i; });
    if (best >= 0) give(l, best);
  });
}
/**
 * The price of a share in a reinvestment: Fidelity's own when the row has it (read since 0.1.40). For an older row it
 * is worked out from the dollars and the shares, but only for a buy of 0.05 share or more: the shares are rounded to
 * 0.001, so for a tiny buy the division says $50.00 where the price was $92.34 (seen live 2026-11-28). No price is
 * better than a wrong one
 */
export const WORKED_PRICE_FROM = 0.05;
function dripPrice(buy: Txn, shares: number, usd: number): number | undefined {
  if (buy.price && buy.price > 0) return cents(buy.price);
  return shares >= WORKED_PRICE_FROM ? cents(usd / shares) : undefined;
}

/**
 * The reinvestments of one account, day and ticker in the order of its payments: each payment gets the buy of the same
 * dollars (a regular and a special dividend of one day are bought back separately, and Fidelity lists the buys in
 * another order: owner 2026-11-29, a $0.08 payment stood beside the $2.84 buy). A payment with no buy of its amount
 * takes the next one left, as before; buys with no payment follow at the end
 */
export function pairBuys(pays: Txn[], buys: Txn[]): Array<Txn | undefined> {
  const left = buys.slice();
  const out: Array<Txn | undefined> = pays.map((p) => {
    const at = left.findIndex((b) => Math.round(Math.abs(b.net) * 100) === Math.round(p.net * 100));
    return at >= 0 ? left.splice(at, 1)[0] : undefined;
  });
  // the payments still alone take the buys left, in order
  out.forEach((b, i) => { if (!b && left.length && !pays[i]!.cancelled && pays[i]!.net > 0) out[i] = left.shift(); });
  return out.concat(left);
}

/**
 * The dividends and the interest of some accounts, the pending ones first, then the newest first: every payment with the reinvestment of the same
 * account, day and ticker beside it. Several payments of one ticker on one day (a regular and a special one) pair in
 * the order Fidelity lists them; a reinvestment with no payment that day keeps a line of its own. Cancelled rows are out
 */
export function payLines(rows: Txn[], accounts: Set<string>): PayLine[] {
  const groups = new Map<string, { pays: Txn[]; buys: Txn[] }>();
  const taxes: Txn[] = [];
  const fees: Txn[] = [];
  rows.forEach((t) => {
    if (t.cancelled || !accounts.has(t.account)) return;
    if (isForeignTax(t)) { taxes.push(t); return; }
    if (isAdrFee(t)) { fees.push(t); return; }
    const pay = isPay(t);
    if (!pay && !isReinvest(t)) return;
    const key = `${t.account}|${t.date}|${t.symbol}`;
    let g = groups.get(key);
    if (!g) { g = { pays: [], buys: [] }; groups.set(key, g); }
    (pay ? g.pays : g.buys).push(t);
  });
  const out: PayLine[] = [];
  groups.forEach((g, key) => {
    const buys = pairBuys(g.pays, g.buys);
    const n = Math.max(g.pays.length, buys.length);
    for (let i = 0; i < n; i++) {
      const pay = g.pays[i];
      const buy = buys[i];
      const of = (pay ?? buy)!;
      const usd = buy ? cents(Math.abs(buy.net)) : 0;
      const shares = buy ? Math.abs(buy.qty) : 0;
      out.push({
        id: `${key}|${i}`,
        account: of.account,
        date: of.date,
        symbol: of.symbol,
        name: securityName(of.desc, of.symbol),
        kind: lineKind(of),
        amount: pay ? cents(pendingAmount(pay) ?? pay.net) : undefined,
        drip: buy ? { shares, usd, price: dripPrice(buy, shares, usd) } : null,
        pending: !!pay && pendingAmount(pay) !== undefined,
        ...(pay?.qualified ? { qualified: pay.qualified } : {}),
      });
    }
  });
  withheldOf(out, taxes, 'foreignTax');
  withheldOf(out, fees, 'fee');
  // the pending ones on top, as Fidelity lists them (it dates them by the day they will post, which the history does not
  // give us: ours carry the day they were announced, so by date alone they hid among that day's paid lines)
  return out.sort((a, b) => (a.pending !== b.pending ? (a.pending ? -1 : 1) : a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * How far back the page looks; everything by default (owner 2026-11-28: "default selector should be All"). The short
 * ones always, the longer years once the history read covers them (activityPeriods)
 */
export const ACTIVITY_PERIODS = ['1M', '3M', 'YTD', '1Y', '2Y', '3Y', '5Y', '10Y', 'All'] as const;
export type ActivityPeriod = typeof ACTIVITY_PERIODS[number];
const ALWAYS: readonly ActivityPeriod[] = ['1M', '3M', 'YTD', '1Y', 'All'];
export const DEFAULT_ACTIVITY_PERIOD: ActivityPeriod = 'All';
export const asActivityPeriod = (v: unknown): ActivityPeriod => ((ACTIVITY_PERIODS as readonly unknown[]).indexOf(v) >= 0 ? (v as ActivityPeriod) : DEFAULT_ACTIVITY_PERIOD);
/**
 * The period pills of an Activity page (owner 2026-12-03: "this is also should growth with time, I mean when we will have
 * full 2Y or 3Y we should add that"): 1M, 3M, YTD, 1Y, then 2Y, 3Y, 5Y and 10Y once the history read reaches back that
 * far in full, by the rule of the balance charts (shared/history.ts coversPeriod: a week of slack), shortest first the
 * same way (YTD by its length), All last. `earliest`: the first day of any row read for the accounts shown, a buy or a
 * transfer too (owner: "depends on history"); null when nothing was read
 */
export function activityPeriods(earliest: string | null, today: string): ActivityPeriod[] {
  const list = ACTIVITY_PERIODS.filter((p) => ALWAYS.indexOf(p) >= 0 || (earliest !== null && coversPeriod(earliest, today, p)));
  return shortestFirst(list, (p) => periodStart(p, today));
}
/** the period drawn: the saved one when the pills have it, else All; the choice stays saved for a longer history */
export const shownActivityPeriod = (chosen: ActivityPeriod, periods: readonly ActivityPeriod[]): ActivityPeriod => (periods.indexOf(chosen) >= 0 ? chosen : 'All');
/** the first day of the rows read, any kind, for some accounts (all of them when `accounts` is left out) */
export function earliestDay(rows: ReadonlyArray<{ date: string; account?: string }>, accounts?: ReadonlySet<string>): string | null {
  let first: string | null = null;
  for (const r of rows) if (r.date && (!accounts || (r.account !== undefined && accounts.has(r.account))) && (first === null || r.date < first)) first = r.date;
  return first;
}

/**
 * The page draws its lines a part at a time and more as it is scrolled (owner 2026-11-28: "pagination ... when we
 * scroll"): the search and the order always work over every line, only the drawing is cut. How many lines to draw after
 * one more part was asked for
 */
export const ACTIVITY_PAGE = 200;
export const nextPage = (drawn: number, total: number): number => Math.min(total, drawn + ACTIVITY_PAGE);
/** the first day of a period that ends today; '' for all of it */
export function periodStart(period: ActivityPeriod, today: string): string {
  if (period === 'All') return '';
  if (period === 'YTD') return `${today.slice(0, 4)}-01-01`;
  const n = Number(period.slice(0, -1));
  return addDays(addMonths(today, period.endsWith('Y') ? -12 * n : -n), 1);
}
export const inPeriod = <T extends { date: string }>(lines: T[], period: ActivityPeriod, today: string): T[] => {
  const from = periodStart(period, today);
  return from ? lines.filter((l) => l.date >= from) : lines;
};

/**
 * The money of a payment that stayed in the account as cash (owner 2026-12-07: "we bouth 0.001 for $0.99 so we can left
 * 1 cent ... we can see that there are 1 cent should be placed to our account"): all of it with no DRIP; with DRIP the
 * cents the buy did not spend, Paid less DRIP $ (both as Fidelity gives them), from a cent up. 0 for a pending payment
 * (not known yet) and for a buy with no payment beside it
 */
export function cashLeft(l: Pick<PayLine, 'amount' | 'drip' | 'pending' | 'foreignTax' | 'fee'>): number {
  if (l.pending || l.amount === undefined) return 0;
  // the foreign tax and the ADR fee are not cash: they were withheld (withheldOf)
  const left = cents(l.amount - (l.drip?.usd ?? 0) - (l.foreignTax ?? 0) - (l.fee ?? 0));
  return left >= 0.01 ? left : 0;
}

/** what the lines add up to: paid, reinvested, left as cash (cashLeft); by tax: app/qualified.ts taxTotals */
export function payTotals(lines: PayLine[]): { paid: number; reinvested: number; cash: number; foreignTax: number; fee: number } {
  let paid = 0, reinvested = 0, cash = 0, foreignTax = 0, fee = 0;
  // a pending payment counts as paid (it is on its way) but as neither reinvested nor left as cash: that is not known yet
  lines.forEach((l) => { paid += l.amount ?? 0; reinvested += l.drip?.usd ?? 0; cash += cashLeft(l); foreignTax += l.foreignTax ?? 0; fee += l.fee ?? 0; });
  return { paid: cents(paid), reinvested: cents(reinvested), cash: cents(cash), foreignTax: cents(foreignTax), fee: cents(fee) };
}
/**
 * The money parts of the totals line that are not zero, in their order (owner 2026-12-03: "so we should see only if
 * there are some non zero non empty value"): paid, reinvested, left as cash. The tax parts: app/qualified.ts taxTotals,
 * which leaves out its zero kinds too; the count of the payments always stays
 */
export type PayPart = 'paid' | 'reinvested' | 'cash' | 'foreignTax' | 'fee';
/**
 * What one payment shows under DRIP $ or in its no-DRIP cell (ui/PayNotes.tsx), one a line: the cash it added after the
 * DRIP, from a cent, then what Fidelity withheld from it, only when it did (owner 2026-12-07: "if we have payout for $0.06
 * and we received $0.05 because of -$0.01 foreign taxes, we can replace $0.05 with $0.05 / -$0.01 foreign taxes, but only
 * if such cases"). None while pending (not known yet)
 */
export type PayNote = { part: 'cash' | 'foreignTax' | 'fee'; usd: number };
export function payNotes(l: Pick<PayLine, 'amount' | 'drip' | 'pending' | 'foreignTax' | 'fee'>): PayNote[] {
  if (l.pending) return [];
  const cash = cashLeft(l);
  const out: PayNote[] = cash > 0 ? [{ part: 'cash', usd: cash }] : [];
  if (l.foreignTax) out.push({ part: 'foreignTax', usd: l.foreignTax });
  if (l.fee) out.push({ part: 'fee', usd: l.fee });
  return out;
}
export function payParts(lines: PayLine[]): Array<{ part: PayPart; usd: number }> {
  const t = payTotals(lines);
  return (['paid', 'reinvested', 'cash', 'foreignTax', 'fee'] as const).map((part) => ({ part, usd: t[part] })).filter((x) => x.usd !== 0);
}

/**
 * Dist. yield % of a ticker for the Activity lines (owner 2026-12-06: "add Dist Yield % column in between Qualified and
 * Paid"): Fidelity's distribution yield of the position (the Dist. rate of Positions, the same for every account that
 * holds it), by ticker. A ticker not held any more has none: the line shows "--", which sorts as 0 (PR 484)
 */
export function distYields(positions: ReadonlyArray<{ symbol?: string; distRate?: number }>): Map<string, number> {
  const out = new Map<string, number>();
  positions.forEach((p) => {
    const symbol = (p.symbol ?? '').trim();
    if (symbol && !out.has(symbol) && typeof p.distRate === 'number' && Number.isFinite(p.distRate)) out.set(symbol, p.distRate);
  });
  return out;
}

export type { SecurityKind };
/**
 * Stock or Fund of a ticker for the Activity lines (owner 2026-12-06: "also we must add security type Stock or Fund"), by
 * ticker from Positions by the rule of the Funds and Stocks chips (derive.ts securityKind): Equity and REITs are a
 * Stock, an ETF, a mutual fund, a money market fund and the rest a Fund. A ticker no account holds any more has none
 */
export function securityKinds(positions: ReadonlyArray<Position>): Map<string, SecurityKind> {
  const out = new Map<string, SecurityKind>();
  positions.forEach((p) => {
    const symbol = (p.symbol ?? '').trim();
    if (symbol && !out.has(symbol)) out.set(symbol, securityKind(p));
  });
  return out;
}
