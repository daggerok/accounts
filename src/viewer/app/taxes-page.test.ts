/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { emptyDataset, type Account, type Dataset } from '../../shared/model';
import type { TaxYtd } from '../../shared/tax-summary';
import type { Txn } from '../../shared/transactions';
import { INCOME_LINES, qualifiedCheck, roomRows, shownYear, taxPage, taxYears } from './taxes-page';
import { DEFAULT_HOUSEHOLD } from './taxes';

// made-up accounts and amounts only; the expected numbers are worked out by hand in the comments
const acct = (number: string, type = 'Brokerage'): Account => ({ number, name: `Acct ${number.slice(-2)}`, group: 'Investment', type, asOf: '2026-12-01T00:00:00Z' });
const A = acct('X10000001');
const B = acct('X10000002');
const ROTH = acct('X10000003', 'ROTH IRA');
const ytd = (boxes: Record<string, number>, o: Partial<TaxYtd> = {}): TaxYtd => ({ asOf: '2026-11-30', boxes, shortTerm: null, longTerm: null, ...o });
const ds: Dataset = {
  ...emptyDataset('2026-12-01T00:00:00Z'),
  accounts: [A, B, ROTH],
  taxSummary: {
    years: {
      '2025': { X10000001: ytd({ '1099-DIV 1A': 10 }, { asOf: '2025-12-31' }) },
      '2026': {
        X10000001: ytd({ '1099-DIV 1A': 1_000, '1099-DIV 1B': 600, '1099-DIV 1C': 400, '1099-INT 1': 100 }, { asOf: '2026-11-29' }),
        X10000002: ytd({}, { shortTerm: 500, longTerm: 200 }),
        X10000003: ytd({ '1099-DIV 1A': 9_999, '1099-DIV 1C': 9_999 }),
      },
      '2024': {},
    },
  },
};

test('the years with any account, the newest first; the chosen one while it is there', () => {
  expect(taxYears(ds.taxSummary)).toEqual(['2026', '2025']);
  expect(taxYears(undefined)).toEqual([]);
  expect(shownYear(['2026', '2025'], '2025')).toBe('2025');
  expect(shownYear(['2026', '2025'], '2024')).toBe('2026');
  expect(shownYear(['2026', '2025'], '')).toBe('2026');
  expect(shownYear([], '2026')).toBe('');
});

test('the taxable shown accounts summed, the tax and the room of the default household', () => {
  const p = taxPage(ds, [A, B, ROTH], '2026', DEFAULT_HOUSEHOLD);
  // the Roth is left out although it has numbers
  expect(p.taxableShown).toBe(2);
  expect(p.columns.map((c) => c.account.number)).toEqual(['X10000001', 'X10000002']);
  expect(p.income.asOf).toBe('2026-11-29');
  expect(p.fallback).toBe(false);
  // federal: wages 125,000 - 32,200 = 92,800; ordinary 400 + 100 + 500 = 1,000 all at 12% = 120; qualified 600 + long 200
  // on top end at 94,600, under 98,900: 0%
  const t = p.tax!;
  expect(t.federal.added).toBeCloseTo(120, 6);
  // NJ: 125,000 - 2,000 - 2 x 1,500 = 120,000 before; + 1,000 dividends + 100 interest + 700 gains = 121,800; 1,800 x 5.525%
  expect(t.nj.added).toBeCloseTo(99.45, 6);
  expect(t.total).toBeCloseTo(219.45, 6);
  expect(t.effectiveRate!).toBeCloseTo(219.45 / 1_800, 9);
  expect(t.nextDollar.shortTerm).toBeCloseTo(0.17525, 6); // 12% + 5.525%
  expect(t.federal.marginalOrdinary).toBe(0.12);
  expect(t.federal.preferentialRate).toBe(0);
  // room: 100,800 - 93,800 = 7,000; 98,900 - 94,600 = 4,300; NJ 150,000 - 121,800 = 28,200 before 6.37%
  expect(p.room).toEqual([
    { key: 'ordinary22', left: 7_000, line: 100_800, used: 93_800 / 100_800, rate: 0.22 },
    { key: 'preferential', left: 4_300, line: 98_900, used: 94_600 / 98_900, rate: 0.15 },
    { key: 'nj', left: 28_200, line: 150_000, used: 121_800 / 150_000, rate: 0.0637 },
  ]);
});

test('the Income rows: every line in Fidelity\'s order, zeros kept, each account\'s part', () => {
  const p = taxPage(ds, [A, B], '2026', DEFAULT_HOUSEHOLD);
  expect(p.rows.map((r) => r.key)).toEqual(INCOME_LINES.map((l) => l.key));
  const row = (k: string) => p.rows.find((r) => r.key === k)!;
  expect(row('ordinaryDividends')).toEqual({ key: 'ordinaryDividends', sub: false, total: 1_000, byAccount: [1_000, 0] });
  expect(row('qualified')).toEqual({ key: 'qualified', sub: true, total: 600, byAccount: [600, 0] });
  expect(row('shortTerm').byAccount).toEqual([0, 500]);
  expect(row('foreignTax')).toEqual({ key: 'foreignTax', sub: false, total: 0, byAccount: [0, 0] });
});

test('nothing for the year or no taxable account shown: no tax, the rows at zero, the room bars empty', () => {
  const none = taxPage(ds, [ROTH], '2026', DEFAULT_HOUSEHOLD);
  expect(none.taxableShown).toBe(0);
  expect(none.tax).toBeNull();
  expect(none.columns).toEqual([]);
  expect(none.rows.every((r) => r.total === 0 && r.byAccount.length === 0)).toBe(true);
  expect(none.room.map((r) => [r.key, r.left, r.used])).toEqual([['ordinary22', null, 0], ['preferential', null, 0], ['nj', null, 0]]);
  const notRead = taxPage(ds, [B], '2025', DEFAULT_HOUSEHOLD);
  expect(notRead.taxableShown).toBe(1);
  expect(notRead.yearRead).toBe(true); // A has 2025, B does not
  expect(taxPage(ds, [A], '2023', DEFAULT_HOUSEHOLD).yearRead).toBe(false);
  expect(notRead.tax).toBeNull();
  // 2025 has rules of its own; a year without them takes the latest and the page says so
  expect([notRead.fallback, notRead.rulesYear]).toEqual([false, '2025']);
  const early = taxPage(ds, [B], '2019', DEFAULT_HOUSEHOLD);
  expect([early.fallback, early.rulesYear]).toEqual([true, '2026']);
});

test('the room at a line and past the top NJ row', () => {
  const rich = taxPage(ds, [A], '2026', { ...DEFAULT_HOUSEHOLD, grossWages: 2_000_000 });
  const [ord, pref, nj] = rich.room;
  expect(ord!.left).toBe(0);
  expect(ord!.used).toBe(1);
  expect(pref!.left).toBe(0);
  expect(nj).toEqual({ key: 'nj', left: null, line: null, used: 1, rate: null });
  expect(roomRows(null, '2026')[0]!.rate).toBe(0.22);
});

test('review FIN11: the payments marked qualified in the year against box 1B of the same accounts', () => {
  // A has 600 in 1B for 2026 (ds above); B none; the Roth is not on the page
  const view = taxPage(ds, [A, B, ROTH], '2026', DEFAULT_HOUSEHOLD);
  const pay = (over: Partial<Txn>): Txn => ({ account: 'X10000001', date: '2026-03-02', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 100, desc: 'DIVIDEND RECEIVED', cancelled: false, qualified: 'yes', ...over });
  const rows: Txn[] = [
    pay({ net: 250 }), pay({ net: 350.004 }),
    pay({ net: 40, qualified: 'no' }), // ordinary
    pay({ net: 70, account: 'X10000003' }), // the Roth: not a column
    pay({ net: 80, date: '2025-12-30' }), // last year
    pay({ net: 90, date: '2026-01-02', traded: '2025-12-31' }), // posted in 2026, taxed as of 2025
    pay({ net: 30, cancelled: true }),
  ];
  // 250 + 350.004 = 600.00 to the cent: it holds
  expect(qualifiedCheck(rows, view)).toEqual({ marked: 600, box1b: 600, holds: true });
  // a payment listed $8 in 1B and $2 in 1C carries one mark, yes: 10 more marked than 1B says
  expect(qualifiedCheck(rows.concat(pay({ net: 10 })), view)).toEqual({ marked: 610, box1b: 600, holds: false });
  // no transactions of the page's accounts, or none read yet: no line
  expect(qualifiedCheck(rows.filter((r) => r.account === 'X10000003'), view)).toBeNull();
  expect(qualifiedCheck(undefined, view)).toBeNull();
  // nothing qualified on either side: no line
  expect(qualifiedCheck([pay({ account: 'X10000002', qualified: 'no' })], taxPage(ds, [B], '2026', DEFAULT_HOUSEHOLD))).toBeNull();
});
