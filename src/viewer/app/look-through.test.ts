/// <reference types="bun" />
/// <reference lib="esnext" />
// The look-through math on made-up funds, tickers and CUSIPs (valid check digits)
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { fundRules, hasNoWeights, heldBy, holdingRow, inFunds, lookPositions, lookSlices, lookThrough, parseHoldingsMeta, parseHoldingsPage, rowCusip, tickersTrusted, usTicker, type HoldingRow, type LookFund, type LookPosition } from './look-through';

const sec = (Name: string, Ticker: string, Identifier: string, weight: number, extra: Record<string, string> = {}): HoldingRow => holdingRow({ Name, Ticker, Identifier, ...extra }, weight, 'security');
const cash = (weight: number): HoldingRow => holdingRow({ Name: 'Cash' }, weight, 'cash');
const fund = (symbol: string, ...rows: HoldingRow[]): LookFund => ({ symbol, status: 'ok', asOf: '2026-12-14', rows });
const pos = (symbol: string, kind: LookPosition['kind'], value: number, name = symbol, cusip = ''): LookPosition => ({ symbol, name, cusip, value, kind });
const run = (positions: LookPosition[], funds: LookFund[], sectors: Record<string, string> = {}, fundTickers: string[] = []) =>
  lookThrough({ positions, funds: Object.fromEntries(funds.map((f) => [f.symbol, f])), sectors, fundTickers: new Set(fundTickers) });
const AAAA = pos('AAAA', 'stock', 1000, 'ALPHA DEMO INC COM', '111111118');
const page = (headers: string[], rows: unknown[], totalRows = rows.length) => parseHoldingsPage({ headers, rows, totalRows })!;

test('a ticker is taken only in the shape of a US one, in the spelling of the Stocks app', () => {
  expect(usTicker('aaaa')).toBe('AAAA');
  expect(['BBB/B', 'BBB B', 'BBB.B', 'BBB-B'].map(usTicker)).toEqual(['BBB-B', 'BBB-B', 'BBB-B', 'BBB-B']);
  expect(['-', '—', '', 'AAAA NA', 'CCCC VX', '1234567D'].map(usTicker)).toEqual(['', '', '', '', '', '']);
  // the exchange of the row says when the ticker is a foreign one
  expect(sec('ALPHA', 'AAA', '', 1, { Exchange: 'London Stock Exchange' }).ticker).toBe('');
  expect(sec('ALPHA', 'AAA', '', 1, { Exchange: 'NYSE' }).ticker).toBe('AAA');
  expect(sec('ALPHA', 'AAA', '', 1, { Exchange: '—' }).ticker).toBe('AAA');
});

test('the CUSIP of a row comes from any identifier column with a valid check digit', () => {
  expect(rowCusip({ Identifier: '111111118' })).toBe('111111118');
  expect(['BBG000000001', '1234567', 'CH0000000001', '111111111', '000000000'].map((Identifier) => rowCusip({ Identifier }))).toEqual(['', '', '', '', '']);
  expect(rowCusip({ CUSIP: '222222101', Identifier: 'x' })).toBe('222222101');
  expect(rowCusip({ Identifier: 'N11111114' })).toBe('N11111114');
});

test('weights are read as the hub reads them', () => {
  const weights = ['8.040649', '15.02%', '-1.04%', '-', ''].map((w) => page(['Name', 'Weight (%)', 'Notional Weight'], [['ALPHA', w, '99']]).rows[0]!.weight);
  expect(weights).toEqual([8.040649, 15.02, -1.04, null, null]);
});

test('a page of objects: a security, cash and a written option', () => {
  const p = page(['Name', 'Ticker', 'Identifier', 'Weight', 'Asset Category'], [
    { Name: 'ALPHA DEMO', Ticker: 'AAAA', Identifier: '111111118', Weight: '50', 'Asset Category': 'EC' },
    { Name: 'Cash & Cash Equivalents', Ticker: '-', Identifier: '-', Weight: '10', 'Asset Category': 'Cash' },
    { Name: 'DEMO US 12/18/26 C100', Ticker: '-', Identifier: '', Weight: '-1.04%', 'Asset Category': 'Equity' },
  ]);
  expect(p.totalRows).toBe(3);
  expect(p.rows.map((r) => r.cls)).toEqual(['security', 'cash', 'other']);
  expect([p.rows[0]!.ticker, p.rows[0]!.cusip, p.rows[0]!.weight]).toEqual(['AAAA', '111111118', 50]);
});

test('a page of arrays in header order; without a weight column or a table it is no page', () => {
  const headers = ['Ticker', 'Name', 'Type', 'Sector', 'Asset Class', 'Market Value', 'Weight (%)', 'Notional Weight'];
  const p = page(headers, [['AAAA', 'ALPHA', 'EQUITY', 'Technology', 'Equity', '1', '40', '39.9'], ['-', 'DEMO CSH FND', 'STIF', 'Cash and/or Derivatives', 'Money Market', '1', '5', '5']]);
  expect(p.rows.map((r) => [r.weight, r.cls])).toEqual([[40, 'security'], [5, 'cash']]);
  expect(parseHoldingsPage({ headers: ['Name', 'Ticker'], rows: [] })).toBeNull();
  expect(hasNoWeights({ headers: ['Name', 'Ticker'], rows: [] })).toBe(true);
  expect(parseHoldingsPage({})).toBeNull();
  expect(hasNoWeights({})).toBe(false);
});

test('cash funds, swaps, options and futures are no companies in brands without a class too; companies named so are', () => {
  const cls = (Name: string, Ticker: string, category = '') => page(['Name', 'Ticker', 'Identifier', 'Weight', 'Asset Category'], [[Name, Ticker, '111111118', '5', category]]).rows[0]!.cls;
  expect(cls('DEMO GOVERNMENT PORTFOLIO', 'DEMXX', 'Money Market Fund, Taxable')).toBe('cash');
  expect(cls('Demo Revere Trust', '-', 'STIV')).toBe('cash');
  expect(cls('US Dollar', 'USD')).toBe('cash');
  expect(cls('ALPHA DEMO INC-SWAP-MREX-L', '111111118-TRS-01/03/28')).toBe('other');
  expect(cls('2027-01-15 Demo 500 ETF C 500.03', '-')).toBe('other');
  expect(cls('DEMO US 03/31/27 C10.07 FLX', '-')).toBe('other');
  expect(cls('', '-', 'DE')).toBe('other');
  expect(page(['Name', 'Ticker', 'Identifier', 'Weight', 'Asset Category'], [['DEMLIQ', '—', 'CMT001142', '1', '—'], ['ROCHA', '-', '', '1', 'Equity'], ['DEMO POOL', '-', '', '1', 'Fixed Income']]).rows.map((r) => r.cls)).toEqual(['other', 'security', 'other']);
  expect(cls('Cash Demo Inc', 'AAAA', 'Common Stock')).toBe('security');
  expect(cls('Forward Demo Corp', 'AAAA')).toBe('security');
});

test('the pages of a fund are only files of its own holdings folder', () => {
  expect(parseHoldingsMeta({ holdings: { pages: ['./holdings/001.json', 'holdings/002.json', '../../evil.json'], asOfDate: '14-Dec-2026' } })).toEqual({ pages: ['001.json', '002.json'], asOf: '14-Dec-2026' });
  expect(parseHoldingsMeta({ holdings: { pages: [] } })).toBeNull();
  expect(parseHoldingsMeta(null)).toBeNull();
});

test('the tickers of a fund are believed when 9 of 10 have the US shape', () => {
  const rows = (...ts: string[]) => ts.map((x) => sec('N', x, '', 1));
  expect(tickersTrusted(rows('AAAA NA', 'CCCC VX', 'AAAA'))).toBe(false);
  expect(tickersTrusted(rows('AAAA', 'BBBB', '-'))).toBe(true);
  expect(tickersTrusted(rows('-'))).toBe(false);
});

test('positions: one entry a symbol, cash apart, pending lines and empty ones out', () => {
  const p = (kind: Position['kind'], symbol: string, currentValue: number, securityType = 'Equity', cusip?: string) => ({ account: '1111', kind, symbol, description: symbol, currentValue, securityType, cusip }) as Position;
  expect(lookPositions([p('position', 'AAAA', 10), p('position', 'AAAA', 5, 'Equity', '111111118'), p('position', 'FNDA', 7, 'Exchange Traded', 'bad'), p('core', 'CASH', 3), p('pending', '', 9), p('position', 'ZZZZ', 0)]))
    .toEqual([pos('AAAA', 'stock', 15, 'AAAA', '111111118'), pos('FNDA', 'fund', 7), pos('CASH', 'cash', 3)]);
});

const round = (n: number): number => Math.round(n * 1e6) / 1e6;
const MAIN = run([AAAA, pos('FNDA', 'fund', 2000), pos('FNDB', 'fund', 1000), pos('FNDC', 'fund', 500), pos('CASH', 'cash', 500)], [
  fund('FNDA', sec('ALPHA DEMO INC', 'AAAA', '111111118', 50), sec('BETA DEMO', 'BBBB', '222222101', 30), sec('BETA DEMO', 'BBBC', '222222200', 10), cash(10)),
  fund('FNDB', sec('ALPHA CLASS A', 'AAAA', '', 40), sec('GAMMA', 'CCCC', '', 35), cash(5)),
  { symbol: 'FNDC', status: 'no-brand', asOf: '', rows: [] },
], { AAAA: 'Technology', BBBB: 'Health Care' });

test('direct and through two funds, one of them of a brand without identifiers', () => {
  expect([MAIN.total, MAIN.direct, MAIN.through, MAIN.rest, MAIN.notCovered, MAIN.cash, MAIN.fundsValue, MAIN.expandedValue, MAIN.tickerJoins]).toEqual([5000, 1000, 2550, 450, 500, 500, 3500, 3000, 1]);
  expect(MAIN.direct + MAIN.through + MAIN.rest + MAIN.notCovered + MAIN.cash).toBeCloseTo(MAIN.total, 6);
  const [a, b, c] = MAIN.companies;
  expect(MAIN.companies.length).toBe(3);
  expect([a!.tickers, a!.direct, a!.through, a!.total, a!.pct, a!.sector, a!.joinedByTicker]).toEqual([['AAAA'], 1000, 1400, 2400, 48, 'Technology', true]);
  expect(a!.via).toEqual([{ fund: 'FNDA', weight: 50, value: 1000 }, { fund: 'FNDB', weight: 40, value: 400 }]);
  expect([b!.tickers, b!.through, b!.pct, b!.sector, b!.classes, b!.joinedByTicker]).toEqual([['BBBB', 'BBBC'], 800, 16, 'Health Care', 2, false]);
  expect([c!.tickers, c!.through, round(c!.pct), c!.sector, c!.byTickerOnly]).toEqual([['CCCC'], 350, 7, '', true]);
  expect(MAIN.funds.map((f) => [f.symbol, f.status, f.identifiedPct, f.weightSum, f.rest])).toEqual([['FNDA', 'ok', 90, 100, 200], ['FNDB', 'ok', 75, 80, 250], ['FNDC', 'no-brand', null, null, 0]]);
  expect(MAIN.overlap).toEqual([{ a: 'FNDA', b: 'FNDB', common: 1, pct: 40 }]);
});

test('a stock held directly meets the row of a brand that publishes a FIGI or nothing', () => {
  const r = run([AAAA, pos('FNDA', 'fund', 1000), pos('FNDB', 'fund', 1000)], [fund('FNDA', sec('Alpha Demo', 'AAAA', 'BBG000000001', 10)), fund('FNDB', sec('ALPHA', 'AAAA', '', 5))]);
  expect(r.companies.map((c) => [c.tickers, c.total, c.via.length])).toEqual([[['AAAA'], 1150, 2]]);
  expect(r.tickerJoins).toBe(2);
});

test('never by the ticker alone: another company, a preferred share and an ambiguous ticker stay apart', () => {
  const r = run([AAAA, pos('FNDB', 'fund', 1000)], [fund('FNDB', sec('OMEGA', 'AAAA', '', 10), sec('ALPHA DEMO 5% PREF', 'AAAA', '', 5))]);
  expect(r.companies.map((c) => [c.name, c.total, c.byTickerOnly])).toEqual([['ALPHA DEMO INC COM', 1000, false], ['OMEGA', 100, true], ['ALPHA DEMO 5% PREF', 50, true]]);
  const two = run([pos('FNDA', 'fund', 1000), pos('FNDB', 'fund', 1000), pos('FNDC', 'fund', 1000)], [fund('FNDA', sec('ALPHA', 'AAAA', '111111118', 10)), fund('FNDB', sec('ALPHA', 'AAAA', '222222101', 10)), fund('FNDC', sec('ALPHA', 'AAAA', '', 10))]);
  expect(two.companies.length).toBe(3);
  expect(two.companies.filter((c) => c.byTickerOnly).length).toBe(1);
});

test('a fund with foreign tickers gives none of them to a US company, nor its sector', () => {
  const r = run([AAAA, pos('FNDX', 'fund', 1000)], [fund('FNDX', sec('ROCHA', 'AAAA NA', 'N11111114', 60), sec('CHOCO', 'CCCC VX', 'H22222220', 30), sec('OMEGA', 'AAAA', '', 10))], { AAAA: 'Technology' });
  expect(r.companies.map((c) => [c.name, c.tickers, c.direct, c.through, c.sector])).toEqual([['ALPHA DEMO INC COM', ['AAAA'], 1000, 0, 'Technology'], ['ROCHA', [], 0, 600, ''], ['CHOCO', [], 0, 300, ''], ['OMEGA', [], 0, 100, '']]);
});

test('the ticker of a bond is its issuer\'s: no sector and no join by it', () => {
  const r = run([AAAA, pos('FNDA', 'fund', 1000)], [fund('FNDA', sec('ALPHA DEMO INC', 'AAAA', '', 50, { Coupon: '4.5' }))], { AAAA: 'Technology' });
  expect(r.companies.map((c) => [c.tickers, c.total, c.sector])).toEqual([[['AAAA'], 1000, 'Technology'], [[], 500, '']]);
});

test('a fund inside a fund stays a fund and is not merged with its issuer', () => {
  const r = run([pos('FNDA', 'fund', 1000)], [fund('FNDA', sec('BETA DEMO', 'BBBB', '222222101', 60), sec('BETA FUND', 'FNDZ', '222222200', 30))], {}, ['FNDZ']);
  expect(r.companies.map((c) => [c.tickers, c.isFund])).toEqual([[['BBBB'], false], [['FNDZ'], true]]);
});

test('the slices of the sectors: looked through and as held', () => {
  const names = { none: 'none', rest: 'rest', notCovered: 'not', cash: 'cash', funds: 'funds' };
  const short = (through: boolean) => lookSlices(MAIN, names, through).map((s) => [s.name, s.value, round(s.pct)]);
  expect(short(true)).toEqual([['Technology', 2400, 48], ['Health Care', 800, 16], ['none', 350, 7], ['rest', 450, 9], ['not', 500, 10], ['cash', 500, 10]]);
  expect(short(false)).toEqual([['Technology', 1000, 20], ['funds', 3500, 70], ['cash', 500, 10]]);
});

test('the companies of the chosen funds, and which of them hold each one', () => {
  expect(inFunds(MAIN.companies, ['FNDB']).map((c) => c.tickers)).toEqual([['AAAA'], ['CCCC']]);
  expect(inFunds(MAIN.companies, [])).toBe(MAIN.companies);
  expect(MAIN.companies.map((c) => heldBy(c, ['FNDA', 'FNDB']))).toEqual(['FNDA, FNDB', 'FNDA', 'FNDB']);
  const rules = fundRules(['FNDA', 'FNDB']);
  expect([rules.toggle('', 'FNDA'), rules.toggle('FNDA', 'FNDB'), rules.toggle('FNDA,FNDB', 'FNDA'), rules.all(''), rules.none('FNDA')]).toEqual(['FNDA', 'FNDA,FNDB', 'FNDB', 'FNDA,FNDB', '']);
  expect(rules.picked('FNDA,GONE')).toEqual(['FNDA']);
  expect(MAIN.companies.map((c) => c.held)).toEqual([['AAAA'], [], []]);
});
