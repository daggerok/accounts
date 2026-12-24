/// <reference lib="esnext" />
// One made-up book that fills every page of the viewer (ui/russian-pages.test.tsx draws them all in Russian): accounts named
// Demo with the tail 1111, tickers that do not exist, round amounts. Nothing here is anybody's holding (public repo).
// Every day is counted from `today`, so the calendar, the periods and the late marks always have something to show
import type { AdpStore, AdpTxn } from '../adp/mykplan';
import type { PayDeduction, WorkforceStore } from '../adp/workforce';
import type { ClosesStore } from '../closes';
import { addDays } from '../dates';
import type { Account, Dataset, Position } from '../model';
import type { PerfFlow, PerfPeriod } from '../performance';
import type { RealizedStore } from '../realized';
import type { Txn, TxnStore } from '../transactions';
import { REALIZED_STORE } from './realized-store';

export const TAXABLE = 'X00001111';
export const ROTH = 'R00001111';

export interface DemoBook { dataset: Dataset; transactions: TxnStore; adp: AdpStore; workforce: WorkforceStore; closes: ClosesStore; realized: RealizedStore }

export function demoBook(today: string): DemoBook {
  const at = `${today}T14:00:00.000Z`;
  const day = (back: number): string => addDays(today, -back);
  const year = today.slice(0, 4);
  const account = (number: string, name: string, group: string, type: string, balance: number, cash: number): Account => ({
    number, name, group, type, balance, cash, asOf: at, todayGl: 12.5, todayGlPct: 0.12, totalGl: 1_500, totalGlPct: 15, costBasis: 9_000, estAnnualIncome: 400, pending: 5,
  });
  const accounts = [account(TAXABLE, 'Demo', 'Investment', 'Brokerage', 21_000, 1_000), account(ROTH, 'Demo Roth', 'Retirement', 'ROTH IRA', 11_000, 500)];

  const security = (acc: string, symbol: string, more: Partial<Position>): Position => {
    const quantity = more.quantity ?? 10;
    const lastPrice = more.lastPrice ?? 100;
    const cost = more.costBasisTotal ?? quantity * lastPrice * 0.9;
    const value = quantity * lastPrice;
    return {
      account: acc, kind: 'position', symbol, description: `${symbol} DEMO`, cusip: `000${symbol}11`.slice(0, 9), securityType: 'Equity', quantity, lastPrice, lastPriceChange: 0.5, lastPriceChangePct: 0.5,
      currentValue: value, todayGl: quantity * 0.5, todayGlPct: 0.5, totalGl: value - cost, totalGlPct: ((value - cost) / cost) * 100, costBasisTotal: cost, costBasisPerShare: cost / quantity,
      percentOfAccount: 10, distRate: 4, secYield: 3.5, estAnnualIncome: value * 0.04, dividendAmount: 1, paymentFrequency: 'Quarterly', exDate: day(-6), payDate: day(-20),
      marketCap: 5_000_000_000, marketCapText: '$5.00B', sector: 'Energy', industry: 'Oil & Gas', low52: lastPrice * 0.7, high52: lastPrice * 1.1, fields: {}, asOf: at, ...more,
    };
  };
  const core = (acc: string, value: number): Position => ({ account: acc, kind: 'core', symbol: 'CORE**', description: 'HELD IN MONEY MARKET', currentValue: value, percentOfAccount: 5, fields: {}, asOf: at });
  const positions: Position[] = [
    security(TAXABLE, 'AAAA', { sector: 'Energy' }),
    security(TAXABLE, 'BBBB', { sector: 'Technology', quantity: 20, lastPrice: 50, costBasisTotal: 1_300, distRate: 0, dividendAmount: undefined, paymentFrequency: undefined, exDate: undefined, payDate: undefined, estAnnualIncome: 0 }),
    security(TAXABLE, 'CCCC', { securityType: 'Exchange Traded Funds', sector: undefined, industry: undefined, paymentFrequency: 'Monthly', distRate: 9, quantity: 100, lastPrice: 40, exDate: day(-2), payDate: day(-5) }),
    security(TAXABLE, 'DDDD', { sector: 'Real Estate', industry: 'REIT', paymentFrequency: 'Monthly', quantity: 30, lastPrice: 60, exDate: day(3), payDate: day(-8) }),
    security(TAXABLE, 'EEEE', { sector: 'Healthcare', paymentFrequency: 'Semi Annually', quantity: 0.5, lastPrice: 300 }),
    security(TAXABLE, 'FFFF', { securityType: 'Mutual Funds', sector: undefined, industry: undefined, paymentFrequency: 'Annually', quantity: 100, lastPrice: 30 }),
    core(TAXABLE, 1_000),
    { account: TAXABLE, kind: 'pending', symbol: 'Pending activity', description: '', currentValue: 5, fields: {}, asOf: at },
    security(ROTH, 'AAAA', { quantity: 40 }),
    security(ROTH, 'CCCC', { securityType: 'Exchange Traded Funds', sector: undefined, industry: undefined, paymentFrequency: 'Monthly', distRate: 9, quantity: 100, lastPrice: 40 }),
    core(ROTH, 500),
  ];

  const HISTORY_DAYS = 800;
  const grow = (top: number) => Array.from({ length: HISTORY_DAYS / 4 }, (_, i) => ({ date: day(HISTORY_DAYS - 4 - i * 4), value: Math.round(top * (0.5 + (0.5 * i) / (HISTORY_DAYS / 4)) + 200 * Math.sin(i / 7)) }));
  const flow = (start: string, k: number): PerfFlow => ({ start, end: today, begin: 9_000, endBalance: 10_000, deposits: 100 * k, withdrawals: 50, dividends: 30 * k, interest: 5, fees: 1, market: 900 - 100 * k, gain: 850 });
  const flows = (): Partial<Record<PerfPeriod, PerfFlow>> => ({ '1M': flow(day(30), 1), '3M': flow(day(91), 2), YTD: flow(`${year}-01-01`, 3), '1Y': flow(day(365), 4), LIFE: flow(day(HISTORY_DAYS), 5) });
  const windows = (v: number): Array<number | null> => [v, v, v, v, v, v, v, null, null];
  const candles = (p: number): NonNullable<Dataset['candles']>[string] => {
    const three = (a: number, b: number, c: number): NonNullable<Dataset['candles']>[string]['D'] => [[day(a), p * 0.9, p * 1.1, p], [day(b), p * 0.8, p * 1.05, p * 0.95], [day(c), p * 0.85, p * 1.2, p]];
    return { asOf: day(1), close: p, since: day(HISTORY_DAYS), D: three(3, 2, 1), W: three(21, 14, 7), M: three(90, 60, 30), Q: three(270, 180, 90), Y: three(1_000, 700, 360), ath: [[p * 1.15, day(200)], [p * 1.15, day(200)]], source: 'fidelity' };
  };

  const dataset: Dataset = {
    version: 1, builtAt: at, asOf: null, accounts, positions, warnings: [],
    history: { [TAXABLE]: grow(21_000), [ROTH]: grow(11_000) }, historyAt: at,
    betas: { AAAA: { beta: 0.8, source: 'stock5y', asOf: day(1) }, BBBB: { beta: 1.4, source: 'stock3y', asOf: day(1) }, CCCC: { beta: 1, source: 'etf3y', asOf: day(1) }, DDDD: { beta: 0.9, source: 'calcMonthly', months: 20, asOf: day(1) }, EEEE: { beta: 0.7, source: 'calcDaily', months: 90, asOf: day(1) } }, betasAt: at,
    performance: { asOf: today, accounts: { [TAXABLE]: flows(), [ROTH]: flows() } }, performanceAt: at,
    taxSummary: { years: {
      [year]: {
        [TAXABLE]: { asOf: day(1), boxes: { '1099-DIV 1A': 1_000, '1099-DIV 1B': 600, '1099-DIV 1C': 400, '1099-DIV 2A': 50, '1099-DIV 5': 40, '1099-DIV 7': 15, '1099-DIV 4': 5, '1099-INT 1': 100, '1099-INT 3': 20, '1099-MISC 3': 10 }, shortTerm: 5.5, longTerm: 20 },
      },
      [String(Number(year) - 1)]: { [TAXABLE]: { asOf: `${Number(year) - 1}-12-31`, boxes: { '1099-DIV 1A': 10 }, shortTerm: null, longTerm: null } },
    } }, taxSummaryAt: at,
    ranges: { AAAA: { asOf: day(1), close: 100, since: day(HISTORY_DAYS), low: windows(80), high: windows(110), source: 'fidelity' }, CCCC: { asOf: day(1), close: 40, since: day(HISTORY_DAYS), low: windows(35), high: windows(45), source: 'fidelity' } }, rangesAt: at,
    candles: { AAAA: candles(100), CCCC: candles(40) }, rangesAsked: [],
  };

  const txn = (acc: string, date: string, mnemonic: string, cat: string, sub: string, dir: string, symbol: string, qty: number, net: number, desc: string, more: Partial<Txn> = {}): Txn => ({ account: acc, date, mnemonic, cat, sub, dir, symbol, qty, net, desc, cancelled: false, ...more });
  const rows: Txn[] = [
    txn(TAXABLE, day(HISTORY_DAYS), 'TFR', 'X2', 'DP', 'D', '', 0, 8_000, 'Electronic Funds Transfer Received'),
    txn(TAXABLE, day(400), 'TFR', 'X2', 'DP', 'W', '', 0, 50, 'Electronic Funds Transfer Paid'),
    txn(TAXABLE, day(700), 'BOT', 'TR', 'BY', 'W', 'GGGG', 5, 500, 'YOU BOUGHT', { price: 100 }),
    txn(TAXABLE, day(300), 'SLD', 'TR', 'SL', 'D', 'GGGG', -5, 600, 'YOU SOLD', { price: 120 }),
    txn(TAXABLE, today, 'BOT', 'TR', 'BY', 'W', 'BBBB', 1, 50, 'YOU BOUGHT', { price: 50 }),
    txn(TAXABLE, today, 'SLD', 'TR', 'SL', 'D', 'EEEE', -0.5, 150, 'YOU SOLD', { price: 300 }),
    txn(TAXABLE, day(20), 'FEE', 'ZZ', 'FE', 'W', 'AAAA', 0, 1, 'ADR FEE'),
    txn(TAXABLE, day(20), 'FRN', 'ZZ', 'TX', 'W', 'AAAA', 0, 2, 'FOREIGN TAX PAID'),
    txn(TAXABLE, day(40), 'DIV', 'DV', 'VP', 'D', 'FFFF', 0, 12, 'LONG-TERM CAP GAIN'),
    txn(TAXABLE, day(41), 'DIV', 'DV', 'VP', 'D', 'FFFF', 0, 3, 'RETURN OF CAPITAL'),
    txn(TAXABLE, day(15), 'INT', 'DV', 'VP', 'D', 'CORE**', 0, 4, 'INTEREST EARNED'),
  ];
  [TAXABLE, ROTH].forEach((acc) => ([['AAAA', 90, 100, 2], ['CCCC', 30, 40, 4], ['DDDD', 30, 60, 1.5]] as const).forEach(([symbol, every, price, pays]) => {
    if (acc === ROTH && symbol === 'DDDD') return;
    rows.push(txn(acc, day(720), 'BOT', 'TR', 'BY', 'W', symbol, 10, 10 * price, 'YOU BOUGHT', { price }));
    for (let back = 5; back < 700; back += every) {
      rows.push(txn(acc, day(back), 'DIV', 'DV', 'VP', 'D', symbol, 0, pays, 'DIVIDEND RECEIVED', { qualified: symbol === 'DDDD' ? 'no' : 'yes' }));
      rows.push(txn(acc, day(back), 'RIN', 'DV', 'RN', 'W', symbol, pays / price, pays, 'REINVESTMENT', { price }));
    }
  }));
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const adpRows: AdpTxn[] = [];
  const FUND = 'Demo Index Fund';
  for (let back = 10; back < 420; back += 14) {
    ([['Contribution - Employee Pre-tax 401k', 'pretax', 60], ['Contribution - Employee Roth 401k', 'roth', 40], ['Contribution - Employer Match', 'match', 50], ['Contribution - Employer Non-Elective', 'nec', 10]] as const)
      .forEach(([type, source, net]) => adpRows.push({ date: day(back), payDate: day(back), fund: FUND, type, kind: 'contribution', source, quantity: net / 20, price: 20, net }));
  }
  adpRows.push({ date: day(60), payDate: '', fund: FUND, type: 'Dividend', kind: 'dividend', source: '', quantity: 1, price: 20, net: 20 });
  adpRows.push({ date: day(50), payDate: '', fund: FUND, type: 'Administrative Fee', kind: 'fee', source: '', quantity: -0.1, price: 20, net: -2 });
  adpRows.push({ date: day(410), payDate: '', fund: FUND, type: 'Rollover In', kind: 'transferIn', source: '', quantity: 25, price: 20, net: 500 });
  adpRows.push({ date: day(100), payDate: '', fund: FUND, type: 'Withdrawal', kind: 'withdrawal', source: '', quantity: -1, price: 20, net: -20 });
  const adpBalances = Array.from({ length: 14 }, (_, i) => ({ date: day(419 - i * 32), fund: FUND, quantity: 25 + i * 18, price: 20 + i * 0.2, value: Math.round((25 + i * 18) * (20 + i * 0.2) * 100) / 100 }));

  // the names of the deductions, `n` paychecks of them: the pre-tax benefits are the $50 of otherPretax
  const named = (n: number): PayDeduction[] => ([['Retirement', '401K', true, 400], ['Retirement', 'Roth', false, 100], ['Benefits', 'Demo Medical', true, 40], ['Benefits', 'Demo Dental', true, 10], ['Benefits', 'Demo Life', false, 3], ['Other', 'Demo Reimbursement', false, -2]] as const)
    .map(([category, name, pretax, amount]) => ({ category, name, pretax, amount: amount * n }));
  const payYear = (y: string, last: string, payDates: number, extra = 0): WorkforceStore['years'][number] => ({
    year: y, lastPayDate: last, payDates, readPayDate: last, wages: 4_000 * payDates, federalTax: 500 * payDates + extra, socialSecurityTax: 240 * payDates, medicareTax: 58 * payDates, stateTax: 150 * payDates, stateDisabilityTax: 5 * payDates,
    familyLeaveTax: 3 * payDates, stateUnemploymentTax: 4 * payDates, otherTaxes: 1, taxes: { 'Federal Income Tax': 500 * payDates + extra }, pretax401k: 400 * payDates, roth401k: 100 * payDates, otherPretax: 50 * payDates, deductions: named(payDates), asOf: at,
  });
  const semimonthly = 2 * (Number(today.slice(5, 7)) - 1) + 1;
  // the 1st and the 15th of every month before, the 1st of this one; the two newest with $50 more federal tax
  const months = Array.from({ length: Number(today.slice(5, 7)) }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const statements = months.flatMap((m) => [`${m}-01`, `${m}-15`]).slice(0, semimonthly).map((payDate, i) => ({
    payDate, order: 0, gross: 4_000, pretax401k: 400, otherPretax: 50, taxes: { 'Federal Income Tax': semimonthly >= 3 && i >= semimonthly - 2 ? 550 : 500 }, deductions: named(1),
  }));
  const closeDays = Array.from({ length: 200 }, (_, i) => i * 4);
  const series = (p: number): ClosesStore['symbols'][string] => ({ from: day(HISTORY_DAYS), asOf: day(4), days: closeDays, closes: closeDays.map((d) => Math.round(p * (0.8 + (0.2 * d) / 800) * 100) / 100) });

  // the made-up closed positions of the fixture, under the two accounts above and in the year of `today`
  const closedYear = REALIZED_STORE.years['2026']!;
  const inYear = <T>(v: T): T => JSON.parse(JSON.stringify(v).replace(/2026-/g, `${year}-`)) as T;
  return {
    dataset,
    transactions: { version: 1, at, synced: { [TAXABLE]: today, [ROTH]: today }, rows },
    adp: { version: 1, at, through: day(1), rows: adpRows, balances: adpBalances },
    workforce: { version: 1, at, years: [payYear(year, `${today.slice(0, 7)}-01`, semimonthly, semimonthly >= 3 ? 100 : 0), payYear(String(Number(year) - 1), `${Number(year) - 1}-12-15`, 24)], w2: [{ year: String(Number(year) - 1), form: 'W-2', jurisdiction: 'Federal', amount: 90_000, label: 'W-2', asOf: at }], statements },
    closes: { version: 1, at, symbols: { AAAA: series(100), BBBB: series(50), CCCC: series(40), DDDD: series(60), GGGG: series(100), SPY: series(500) }, asked: {} },
    realized: { version: 1, at, years: { [year]: { [TAXABLE]: inYear(closedYear.X00001111!), [ROTH]: inYear(closedYear.X00002222!) } } },
  };
}
