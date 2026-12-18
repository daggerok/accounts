/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLAUSES, brokenProblems, checkBalanceHistory, checkTransactions, checkGridRows, checkPage, describe, findingsOf, leftOutFindings, mergeReport, shouldStore, type Finding } from './contract';
import { ROWS } from './fixtures/grid';

beforeAll(() => GlobalRegistrator.register({ url: 'https://digital.fidelity.com/ftgw/digital/portfolio/positions' }));
afterAll(() => GlobalRegistrator.unregister());

const errors = (fs: Finding[]) => fs.filter((f) => f.level === 'error');
const clone = () => JSON.parse(JSON.stringify(ROWS)) as Array<Record<string, unknown>>;

test('the map is accurate: unique ids, every file it points to exists', () => {
  const ids = CLAUSES.map((c) => c.id);
  expect(new Set(ids).size).toBe(ids.length);
  CLAUSES.forEach((c) => c.usedIn.forEach((f) => expect(existsSync(join(__dirname, '..', '..', f))).toBe(true)));
});

test('rows shaped like the Fidelity ones pass; every kind of change is caught with its entry', () => {
  expect(errors(checkGridRows(clone()))).toEqual([]);
  expect(checkGridRows([])[0]!.id).toBe('grid.api');
  // another grid of the page: one finding with the names of its fields, not four about missing kinds
  expect(checkGridRows([{ lot: 1, acquired: 'x' }, { lot: 2 }])).toEqual([{ id: 'grid.api', level: 'error', problem: 'the grid that was read is not the positions one (2 rows without a row kind, fields lot, acquired)' }]);
  const gone = clone().map((r) => { if (r.rowType === 'POSITION') delete r.curVal; return r; });
  expect(errors(checkGridRows(gone))).toEqual([{ id: 'grid.fields', level: 'error', problem: 'POSITION.curVal is gone' }]);
  const renamed = clone().map((r) => (r.rowType === 'POSITION' ? { ...r, rowType: 'HOLDING' } : r));
  expect(checkGridRows(renamed).map((f) => `${f.level} ${f.id} ${f.problem}`)).toEqual(['error grid.rowTypes no POSITION rows', 'warning grid.rowTypes a new row kind: HOLDING']);
  // the notice names each problem of a broken check once, the warning of the same check after it, nothing of others
  expect(brokenProblems(checkGridRows(renamed).concat([{ id: 'asOf', level: 'warning', problem: 'no line' }]))).toEqual(['no POSITION rows', 'a new row kind: HOLDING']);
  expect(brokenProblems([{ id: 'asOf', level: 'warning', problem: 'no line' }])).toEqual([]);
  const plain = clone().map((r) => (r.rowType === 'POSITION' ? { ...r, qty: 2.5 } : r));
  expect(errors(checkGridRows(plain))[0]!.problem).toContain('POSITION.qty is not a { val, disp } cell');
  const dates = clone().map((r) => (r.rowType === 'POSITION' && r.exDvDte ? { ...r, exDvDte: { val: 1, disp: '2026-12-12' } } : r));
  expect(errors(checkGridRows(dates))[0]!.id).toBe('grid.dates');
  const fraction = clone().map((r) => (r.rowType === 'POSITION' && r.todGLPct ? { ...r, todGLPct: { val: 0.0101, disp: '+1.01%' } } : r));
  // a fraction under 0.5 is skipped as too small to judge; a value of 1.5 shown as 150% is not
  expect(errors(checkGridRows(fraction))).toEqual([]);
  const unit = clone().map((r) => (r.rowType === 'POSITION' && r.todGLPct ? { ...r, todGLPct: { val: 1.5, disp: '+150.00%' } } : r));
  expect(errors(checkGridRows(unit))[0]!.id).toBe('grid.percents');
});

test('a portfolio page: the account list, the As of line, the refresh button', () => {
  document.body.innerHTML = `<div class="acct-selector__group"><h3 class="acct-selector__group-name">Investment</h3>
    <div class="acct-selector__acct-wrapper"><span class="acct-selector__acct-name">A</span><span class="acct-selector__acct-num">X1</span><div class="acct-selector__balance-wrapper"></div></div></div>
    <p>As of Nov-20-2026 4:01 p.m. ET</p><button>Refresh Positions</button>`;
  expect(checkPage(document, true)).toEqual([]);
  document.body.innerHTML = '<div class="accounts-v2"></div>';
  expect(checkPage(document, true).map((f) => `${f.level} ${f.id}`)).toEqual(['error sidebar', 'warning asOf', 'warning refresh']);
  expect(checkPage(document, false).map((f) => f.id)).toEqual(['sidebar', 'asOf']);
});

test('BalanceHistory answers', () => {
  expect(checkBalanceHistory({ balHistoryDetail: { balances: [{ value: 1, date: '11/20/2026' }] } })).toEqual([]);
  expect(checkBalanceHistory({ data: [] })[0]!.problem).toContain('no balHistoryDetail.balances');
  expect(checkBalanceHistory({ balHistoryDetail: { balances: [{ value: '1', date: '2026-11-20' }] } })[0]!.id).toBe('balanceHistory');
});

test('a report names the files to fix, and a later partial check keeps the other results', () => {
  expect(describe({ id: 'sidebar', level: 'error', problem: 'not found: .x' })).toBe('✗ sidebar: not found: .x (fix in src/userscript/read.ts)');
  const a = { at: '1', checked: ['grid.fields', 'sidebar'], findings: [{ id: 'grid.fields', level: 'error' as const, problem: 'p' }] };
  const b = { at: '2', checked: ['sidebar'], findings: [] };
  expect(mergeReport(a, b).findings.map((f) => f.id)).toEqual(['grid.fields']);
  expect(mergeReport(a, { at: '3', checked: ['grid.fields'], findings: [] }).findings).toEqual([]);
});

test('a read judges only what it checked: an old sign-in finding is not a change of the grid', () => {
  const findings = [{ id: 'adp.login', level: 'error' as const, problem: 'no input fields on the ADP login page after 60 s' }, { id: 'grid.fields', level: 'warning' as const, problem: 'x' }];
  expect(findingsOf(findings, ['grid.api', 'grid.fields']).map((f) => f.id)).toEqual(['grid.fields']);
  expect(findingsOf(findings, [])).toEqual([]);
});

test('transactions answers: every payment row has the day it posted', () => {
  const row = (cat: string, dateDetail: Record<string, unknown>) => ({ catDetail: { txnCatCode: cat }, dateDetail });
  expect(checkTransactions({ data: { transactions: [row('DV', { tradedDate: 1, postedDate: 2 }), row('TR', { tradedDate: 1 })] } })).toEqual([]); // a trade needs none
  const broken = checkTransactions({ data: { transactions: [row('DV', { tradedDate: 1, postedDate: 2 }), row('DV', { tradedDate: 1 }), row('DV', { tradedDate: 1, postedDate: null })] } });
  expect(broken).toHaveLength(1);
  expect(broken[0]!.id).toBe('transactions.posted');
  expect(broken[0]!.problem).toContain('2 of 3 payments');
  expect(checkTransactions({ data: {} })).toEqual([]); // no list: parseTransactions already stops the read
});

test('a Positions view with only the overview columns is told at once (owner 2026-12-04: "what is wrong with dividends?")', () => {
  const overview = clone().map((r) => { if (r.rowType === 'POSITION') { delete r.sector; delete r.exDvDte; delete r.distYld; } return r; });
  expect(errors(checkGridRows(overview))).toEqual([]);
  expect(checkGridRows(overview).filter((f) => f.id === 'grid.view')).toEqual([{ id: 'grid.view', level: 'warning', problem: 'the Positions view has no Sector, Ex-date or Dist. yield column: choose a view with them on Fidelity Positions' }]);
  expect(checkGridRows(clone()).some((f) => f.id === 'grid.view')).toBe(false);
});

test('shouldStore: a lost field or a changed percent unit stops the store, a missing view or a warning does not', () => {
  const gone = clone().map((r) => { if (r.rowType === 'POSITION') delete r.curVal; return r; });
  expect(shouldStore(checkGridRows(gone))).toBe(false);
  const unit = clone().map((r) => (r.rowType === 'POSITION' && r.todGLPct ? { ...r, todGLPct: { val: 1.5, disp: '+150.00%' } } : r));
  expect(shouldStore(checkGridRows(unit))).toBe(false);
  expect(shouldStore(checkGridRows([]))).toBe(false);
  const overview = clone().map((r) => { if (r.rowType === 'POSITION') { delete r.sector; delete r.exDvDte; delete r.distYld; } return r; });
  expect(shouldStore(checkGridRows(overview))).toBe(true);
  expect(shouldStore(checkGridRows(clone()))).toBe(true);
  expect(shouldStore([{ id: 'grid.view', level: 'error', problem: 'x' }, { id: 'grid.fields', level: 'warning', problem: 'y' }])).toBe(true);
});

test('places the page reader left out as the grid\'s own objects make one warning that names them, and never block the store', () => {
  expect(leftOutFindings(undefined)).toEqual([]);
  expect(leftOutFindings([])).toEqual([]);
  const f = leftOutFindings(['lots.params', 'grid', 7, '']);
  expect(f).toEqual([{ id: 'grid.api', level: 'warning', problem: "left out of the rows as the grid's own objects, not data: lots.params, grid" }]);
  expect(shouldStore(f)).toBe(true);
});
