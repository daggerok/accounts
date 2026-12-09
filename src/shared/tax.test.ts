/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { Txn } from './transactions';
import { markQualified, mergeMarks, parseTaxDetail, parseTaxStore, qualifiedBySymbol, shelterOf, taxKey, taxRequest, taxable, withYear, yearsToRead } from './tax';

// made-up accounts, securities and amounts
const item = (boxNumber: string, recordType: string, cusip: string | null, entryDate: string | null, transactionAmount = '1.00') => ({ boxNumber, recordType, cusip, entryDate, transactionAmount, formType: '1099-DIV' });
const answer = (accts: Array<{ acctNum: string; taxIncomeDetails: unknown[] }>) => ({ data: { getTaxInfoDetail: { taxActivityDetails: { taxYear: 2026, formType: '1099-DIV', acctDetails: accts } } } });
const txn = (over: Partial<Txn>): Txn => ({ account: 'T1', date: '2026-03-02', mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: 'AAA', qty: 0, net: 1, desc: 'DIVIDEND RECEIVED', cancelled: false, cusip: 'C0000AAA1', ...over });

test('the request asks every account for the ordinary dividends of the year', () => {
  expect(taxRequest([{ number: 'T1' }, { number: 'T2' }], 2026)).toEqual({ parameters: { acctDetails: [{ acctNum: 'T1' }, { acctNum: 'T2' }], taxYear: 2026, formType: '1099-DIV', boxNumber: '1A' } });
});

test('the marks: dated payment lines of box 1B and 1C, sums and other boxes left out', () => {
  const marks = parseTaxDetail(answer([
    { acctNum: 'T1', taxIncomeDetails: [
      item('1B', 'C', 'C0000AAA1', '2026-03-02'),
      item('1C', 'C', 'C0000BBB2', '2026-03-02'),
      item('1B', 'B', 'C0000AAA1', null), // the sum of a security
      item('1B', 'A', null, '2026-11-27'), // the total of the box
      item('5', 'A', null, '2026-11-27'),
      item('1A', 'C', 'C0000CCC3', '2026-03-02'), // not a box that says qualified or not
      item('1B', 'C', 'C0000DDD4', 'soon'),
    ] },
    { acctNum: 'T2', taxIncomeDetails: [{ ...item('1C', 'C', null, '2026-04-01'), cusip: 123456789 }] },
  ]));
  expect(marks).toEqual({ marks: { 'T1|2026-03-02|C0000AAA1': 'yes', 'T1|2026-03-02|C0000BBB2': 'no', 'T2|2026-04-01|123456789': 'no' }, conflicts: 0 });
  expect(() => parseTaxDetail({ data: {} })).toThrow('no acctDetails');
  // review FIN11: a payment listed in both boxes (after the 1099: $8.00 in 1B, $2.00 in 1C) is one conflict, the bigger part
  // gives the mark; a second line of the same box adds up ($1.50 + $1.50 in 1C beat $2.00 in 1B)
  const split = parseTaxDetail(answer([{ acctNum: 'T1', taxIncomeDetails: [
    item('1B', 'C', 'C0000AAA1', '2026-03-02', '8.00'), item('1C', 'C', 'C0000AAA1', '2026-03-02', '2.00'),
    item('1C', 'C', 'C0000BBB2', '2026-03-02', '1.50'), item('1B', 'C', 'C0000BBB2', '2026-03-02', '2.00'), item('1C', 'C', 'C0000BBB2', '2026-03-02', '1.50'),
    item('1C', 'C', 'C0000CCC3', '2026-03-02', '5.00'),
  ] }]));
  expect(split).toEqual({ marks: { 'T1|2026-03-02|C0000AAA1': 'yes', 'T1|2026-03-02|C0000BBB2': 'no', 'T1|2026-03-02|C0000CCC3': 'no' }, conflicts: 2 });
  expect(() => parseTaxDetail(null)).toThrow();
});

test('an account that is not taxed as it is paid: tax-free or tax-deferred', () => {
  expect(shelterOf({ type: 'ROTH IRA', group: 'Retirement' })).toBe('free');
  expect(shelterOf({ type: 'HSA' })).toBe('free');
  // the type says only IRA, the name the owner gave says Roth: tax-free, not tax-deferred
  expect(shelterOf({ type: 'IRA', group: 'Retirement', name: 'Demo ROTH IRA' })).toBe('free');
  expect(shelterOf({ group: 'Retirement', name: 'Demo Roth' })).toBe('free');
  expect(shelterOf({ type: 'Brokerage', group: 'Investment', name: 'Stocks' })).toBeNull();
  expect(shelterOf({ type: 'Traditional IRA', group: 'Retirement' })).toBe('deferred');
  expect(shelterOf({ group: 'Retirement' })).toBe('deferred');
  expect(shelterOf({ type: '401(k)' })).toBe('deferred');
  expect(shelterOf({ type: 'Brokerage', group: 'Investment' })).toBeNull();
  expect(taxable({ type: 'Brokerage', group: 'Investment' })).toBe(true);
  expect(taxable({ type: 'ROTH IRA', group: 'Retirement' })).toBe(false);
  expect(taxable({ group: 'Retirement' })).toBe(false);
  expect(taxable({ type: 'Traditional IRA', group: 'Investment' })).toBe(false);
  expect(taxable({ type: 'HSA' })).toBe(false);
  expect(taxable({ type: '401(k)' })).toBe(false);
  expect(taxable({})).toBe(true);
});

test('marks go on the dividends of the year by account, day and CUSIP, and come off when no longer listed', () => {
  const marks = { [taxKey('T1', '2026-03-02', 'C0000AAA1')]: 'yes' as const, [taxKey('T1', '2026-03-02', 'C0000BBB2')]: 'no' as const };
  const rows = [
    txn({}),
    txn({ symbol: 'BBB', cusip: 'C0000BBB2' }),
    txn({ account: 'T2', qualified: 'no' }), // another account, not read: keeps what it has
    txn({ mnemonic: 'RIN', sub: 'RN', dir: 'W', net: -1 }), // the reinvestment buy of the same day is not a payment
    txn({ cusip: undefined }), // read before the CUSIP was kept
    txn({ date: '2025-03-02', qualified: 'yes' }), // another year keeps what it has
    txn({ symbol: 'GONE', cusip: 'C0000GONE', qualified: 'yes' }), // Fidelity took it back
    txn({ cancelled: true }),
  ];
  const read = { T1: [2026] };
  const out = markQualified(rows, marks, read);
  expect(out.map((r) => r.qualified)).toEqual(['yes', 'no', 'no', undefined, undefined, 'yes', undefined, undefined]);
  expect('qualified' in out[6]!).toBe(false);
  expect(out[2]).toBe(rows[2]!); // an unchanged row is the same object
  // nothing to change: the same array, so the caller sees that nothing is to be stored
  expect(markQualified(out, marks, read)).toBe(out);
  // the mark is the last key, as in a stored row, so a fresh read marked again equals the stored one key by key
  expect(Object.keys(out[0]!).pop()).toBe('qualified');
});

test('a read of one year of some accounts replaces their marks of that year and keeps the others', () => {
  const old = { 'T1|2026-03-02|A': 'yes' as const, 'T1|2026-04-02|A': 'yes' as const, 'T1|2025-04-02|A': 'yes' as const, 'R9|2026-03-02|A': 'no' as const };
  expect(mergeMarks(old, { 'T1|2026-03-02|A': 'no' }, [{ number: 'T1' }], 2026)).toEqual({ 'T1|2025-04-02|A': 'yes', 'R9|2026-03-02|A': 'no', 'T1|2026-03-02|A': 'no' });
  expect(withYear({ T1: [2026] }, [{ number: 'T1' }, { number: 'T2' }], 2025)).toEqual({ T1: [2025, 2026], T2: [2025] });
  expect(withYear({ T1: [2026] }, [{ number: 'T1' }], 2026)).toEqual({ T1: [2026] });
});

test('the years to read: this year always, an earlier one once, the last one again until its 1099 is final', () => {
  const a = [{ number: 'T1' }, { number: 'T2' }];
  expect(yearsToRead(2024, '2026-11-29', a, {})).toEqual([2024, 2025, 2026]);
  expect(yearsToRead(2024, '2026-11-29', a, { T1: [2024, 2025, 2026], T2: [2024, 2025, 2026] })).toEqual([2026]);
  // an account of another login has not got 2025 yet
  expect(yearsToRead(2024, '2026-11-29', a, { T1: [2024, 2025, 2026], T2: [2024] })).toEqual([2025, 2026]);
  expect(yearsToRead(2024, '2027-02-10', a, { T1: [2024, 2025, 2026], T2: [2024, 2025, 2026] })).toEqual([2026, 2027]);
  expect(yearsToRead(2028, '2026-11-29', a, {})).toEqual([2026]);
  // a corrected 1099 after March: the last year again on the 1st and the 15th
  const all = { T1: [2024, 2025, 2026], T2: [2024, 2025, 2026] };
  expect(yearsToRead(2024, '2026-12-01', a, all)).toEqual([2025, 2026]);
  expect(yearsToRead(2024, '2026-12-15', a, all)).toEqual([2025, 2026]);
  expect(yearsToRead(2024, '2026-12-02', a, all)).toEqual([2026]);
});

test('per ticker and in dollars', () => {
  const rows = [txn({ qualified: 'yes', net: 2 }), txn({ date: '2026-06-02', qualified: 'yes', net: 3 }), txn({ symbol: 'BBB', qualified: 'no', net: 5 }), txn({ symbol: 'CCC', qualified: 'yes', net: 1 }), txn({ symbol: 'CCC', qualified: 'no', net: 1, account: 'T2' }), txn({ symbol: 'DDD' })];
  const by = qualifiedBySymbol(rows);
  expect(by.get('AAA')).toEqual({ kind: 'yes', yes: 2, no: 0, held: 0 });
  expect(by.get('BBB')).toEqual({ kind: 'no', yes: 0, no: 1, held: 0 });
  expect(by.get('CCC')).toEqual({ kind: 'mixed', yes: 1, no: 1, held: 0 });
  expect(by.has('DDD')).toBe(false);
});

test('the stored tax info is read back or refused', () => {
  expect(parseTaxStore(JSON.stringify({ version: 2, at: 'x', years: { T1: [2026] }, marks: {} }))?.years).toEqual({ T1: [2026] });
  expect(parseTaxStore(JSON.stringify({ version: 1, year: 2026, at: 'x', marks: {} }))).toBeNull(); // the first shape: read anew
  expect(parseTaxStore('{"version":2}')).toBeNull();
  expect(parseTaxStore('nope')).toBeNull();
});

test('a non-qualified payment 121 days or more after the account first had the security counts as held', () => {
  const rows = [
    txn({ symbol: 'OLD', date: '2026-01-02', mnemonic: 'BOT', cat: 'BY', sub: 'OC' }),
    txn({ symbol: 'OLD', date: '2026-05-04', qualified: 'no' }), // 122 days later
    txn({ symbol: 'NEW', date: '2026-04-01', mnemonic: 'BOT', cat: 'BY', sub: 'OC' }),
    txn({ symbol: 'NEW', date: '2026-05-04', qualified: 'no' }), // 33 days later: the holding period may not have passed
  ];
  const by = qualifiedBySymbol(rows);
  expect([by.get('OLD')!.held, by.get('NEW')!.held]).toEqual([1, 0]);
});

test('a payment posted after its "as of" day takes the mark of its "as of" day, also across the new year', () => {
  const marks = { [taxKey('T1', '2026-11-27', 'C0000AAA1')]: 'yes' as const, [taxKey('T1', '2025-12-31', 'C0000BBB2')]: 'no' as const };
  const rows = [
    txn({ date: '2026-12-02', traded: '2026-11-27' }), // posted Dec-02, "as of 2026-11-27"
    txn({ date: '2026-01-02', traded: '2025-12-31', symbol: 'BBB', cusip: 'C0000BBB2' }), // as of last year, posted in January
  ];
  const out = markQualified(rows, marks, { T1: [2025, 2026] });
  expect(out.map((r) => r.qualified)).toEqual(['yes', 'no']);
});
