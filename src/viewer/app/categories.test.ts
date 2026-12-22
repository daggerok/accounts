/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { categories, categoriesCsv, categoriesFile, members, membersCsv, membersFile, pickOpen } from './categories';
import { yieldFigures } from './div-analytics';

const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: 'X00001111', kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const ps: Position[] = [
  pos('AAAA', { sector: 'Technology', securityType: 'Equity', currentValue: 600, costBasisTotal: 400 }),
  pos('BBBB', { sector: 'Technology', securityType: 'Equity', currentValue: 200, costBasisTotal: 300 }),
  pos('CCCC', { sector: 'Utilities', securityType: 'Equity', currentValue: 100, costBasisTotal: 100 }),
  pos('FFFF', { securityType: 'Exchange Traded', currentValue: 70 }),
  { account: 'X00001111', kind: 'core', symbol: 'CORE', description: 'Demo cash', fields: {}, currentValue: 50 },
  { account: 'X00001111', kind: 'pending', symbol: 'Pending', description: 'Demo pending', fields: {}, currentValue: 999 },
];

test('by sector: value, invested, gain and share, largest first, funds and cash apart', () => {
  const rows = categories(ps, 'sector');
  expect(rows.map((r) => r.name)).toEqual(['Technology', 'Utilities', 'Other', 'Cash']);
  const tech = rows[0]!;
  expect([tech.value, tech.invested, tech.gain]).toEqual([800, 700, 100]);
  expect(tech.pct).toBeCloseTo(78.431, 2);
  expect(tech.gainPct).toBeCloseTo(14.2857, 3);
  expect(rows.reduce((s, r) => s + r.pct, 0)).toBeCloseTo(100);
});

test('cash gains nothing; a category with no cost basis has no gain at all', () => {
  const rows = categories(ps, 'sector');
  const cash = rows.find((r) => r.name === 'Cash')!;
  expect([cash.invested, cash.gain, cash.gainPct]).toEqual([50, 0, 0]);
  const other = rows.find((r) => r.name === 'Other')!;
  expect([other.value, other.invested, other.gain, other.gainPct]).toEqual([70, 0, null, null]);
});

test('by security type: Exchange Traded is named ETF; no positions, no rows', () => {
  expect(categories(ps, 'type').map((r) => r.name)).toEqual(['Equity', 'ETF', 'Cash']);
  expect(categories([], 'sector')).toEqual([]);
});

test('the export: header, one line a category, names with a comma quoted', () => {
  const csv = categoriesCsv([{ name: 'Demo, Inc', value: 10.005, invested: 8, gain: 2, gainPct: 25, pct: 100, income: 1.005, incomeShare: 100 }, { name: 'X', value: 1, invested: 0, gain: null, gainPct: null, pct: 0, income: null, incomeShare: null }]);
  expect(csv).toBe('Name,Value,Invested,Gain,Gain %,Allocation %,Annual dividends,Income share %\n"Demo, Inc",10.01,8,2,25,100,1,100\nX,1,0,,,0,,\n');
  expect(categoriesFile('sector', '2026-12-20')).toBe('accounts-categories-sector-2026-12-20.csv');
});

test('members: the securities of a category, the same symbol of two accounts is one row, share inside the category', () => {
  const two: Position[] = [...ps, pos('AAAA', { account: 'X00002222', sector: 'Technology', securityType: 'Equity', quantity: 5, currentValue: 200, costBasisTotal: 100 })];
  two[0] = { ...two[0]!, quantity: 10 };
  const rows = members(two, 'sector', 'Technology');
  expect(rows.map((r) => r.symbol)).toEqual(['AAAA', 'BBBB']);
  const a = rows[0]!;
  expect([a.value, a.invested, a.gain, a.quantity]).toEqual([800, 500, 300, 15]);
  expect(a.pct).toBeCloseTo(800 / 1000 * 100);
  expect(rows[1]!.quantity).toBeNull();
  expect(rows.reduce((s, r) => s + r.pct, 0)).toBeCloseTo(100);
});

test('members: cash lines are the Cash category, a category with no cost basis has no gain, an unknown one is empty', () => {
  expect(members(ps, 'sector', 'Cash').map((r) => [r.symbol, r.value, r.gain])).toEqual([['CORE', 50, 0]]);
  expect(members(ps, 'sector', 'Other')[0]!.gain).toBeNull();
  expect(members(ps, 'sector', 'Nope')).toEqual([]);
  expect(members(ps, 'type', 'ETF').map((r) => r.symbol)).toEqual(['FFFF']);
});

test('pickOpen keeps the saved category only while the list has it', () => {
  const rows = categories(ps, 'sector');
  expect(pickOpen(rows, 'Utilities')).toBe('Utilities');
  expect(pickOpen(rows, 'Gone')).toBeUndefined();
  expect(pickOpen(rows, '')).toBeUndefined();
  expect(pickOpen(rows, undefined)).toBeUndefined();
});

test('the securities export and its file name', () => {
  const csv = membersCsv([{ symbol: 'AAAA', description: 'Demo, Inc', quantity: 15, value: 800, invested: 500, gain: 300, gainPct: 60, pct: 100, income: 12, incomeShare: 40 }]);
  expect(csv).toBe('Symbol,Name,Shares,Value,Invested,Gain,Gain %,Allocation %,Annual dividends,Income share %\nAAAA,"Demo, Inc",15,800,500,300,60,100,12,40\n');
  expect(membersFile('sector', 'Consumer Cyclical', '2026-12-21')).toBe('accounts-categories-sector-consumer-cyclical-2026-12-21.csv');
});

test('annual dividends: the Yield card estimate by category and security, shares of the whole; unknown is null, never 0', () => {
  const paid: Position[] = [
    pos('AAAA', { sector: 'Technology', currentValue: 600, estAnnualIncome: 30 }),
    pos('AAAA', { account: 'X00002222', sector: 'Technology', currentValue: 200, estAnnualIncome: 10 }),
    pos('BBBB', { sector: 'Technology', currentValue: 100 }),
    pos('CCCC', { sector: 'Utilities', currentValue: 100, estAnnualIncome: 60 }),
    pos('DDDD', { sector: 'Energy', currentValue: 100 }),
    pos('EEEE', { sector: 'Health', currentValue: 100, estAnnualIncome: 0 }),
    { account: 'X00001111', kind: 'core', symbol: 'CORE', description: 'Demo cash', fields: {}, currentValue: 50, estAnnualIncome: 5 },
  ];
  const rows = categories(paid, 'sector');
  const by = (n: string) => { const r = rows.find((x) => x.name === n)!; return [r.income, r.incomeShare]; };
  expect(by('Technology')).toEqual([40, 40]);
  expect(by('Utilities')).toEqual([60, 60]);
  expect(by('Health')).toEqual([0, 0]);
  expect(by('Energy')).toEqual([null, null]);
  expect(by('Cash')).toEqual([null, null]);
  expect(rows.reduce((s, r) => s + (r.income ?? 0), 0)).toBe(yieldFigures(paid).income);
  expect(members(paid, 'sector', 'Technology').map((r) => [r.symbol, r.income, r.incomeShare])).toEqual([['AAAA', 40, 40], ['BBBB', null, null]]);
});
