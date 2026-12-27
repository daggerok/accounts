/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { slipPage, slipPdf } from '../fixtures/pay-slip-pdf';
import { WORKFORCE_API, WorkforceSignedOut, deductionRows, isStatementPdf, parsePayList, parseStatement, parseW2, parseWorkforceStore, payDatesByYear, payListUrl, payOfYear, payYear, readWorkforce, recolumn, sameWorkforce, sheetStatements, statementPdfUrl, statementUrl, statementsToRead, taxStatementsUrl, workforceAllowed, workforceFromRows, workforceNews, type PayYear, type WorkforceStore } from './workforce';

// every id and amount here is made up (public repo)
const W = 'WORKER0FAKE';
const href = (sid: string) => `/payroll/v1/workers/${W}/pay-statements/${sid}`;
const image = (sid: string) => `${href(sid)}/images/I${sid}`;
const money = (n: number) => ({ amountValue: n, currencyCode: 'USD' });
const listJson = {
  payStatements: [
    { payDate: '2026-11-27', netPayAmount: money(2000), grossPayAmount: money(3500), totalHours: 80, payDetailUri: { href: href('S6') }, statementImageUri: { href: '/x' }, payAdjustmentIndicator: false },
    { payDate: '2026-11-13', netPayAmount: money(2000), grossPayAmount: money(3500), payDetailUri: { href: href('S5') } },
    { payDate: '2025-12-26', netPayAmount: money(1900), grossPayAmount: money(3300), payDetailUri: { href: href('S4') } },
    { payDate: '2025-12-26', netPayAmount: money(10), grossPayAmount: money(20), payDetailUri: { href: href('S4A') }, payAdjustmentIndicator: true },
    { payDate: '2025-12-12', payDetailUri: { href: href('S3') } },
    { payDate: '2024-12-27', payDetailUri: { href: href('S2') } },
    { payDate: 'not a day', payDetailUri: { href: href('S1') } },
    { payDate: '2024-06-01', payDetailUri: { href: '/somewhere/else' } },
  ],
  retirementPlanIndicator: true,
};
const statementJson = (payDate: string, wagesYtd: number) => ({
  payStatement: {
    payDate,
    payPeriod: { startDate: '2026-11-08', endDate: '2026-11-21' },
    netPayAmount: money(2000),
    grossPayAmount: money(3500),
    grossPayYTDAmount: money(wagesYtd),
    earnings: [{ earningCodeName: 'Regular   ', earningAmount: money(3500), earningYTDAmount: money(wagesYtd), preTaxIndicator: false }],
    deductionCategoryDetails: [{ deductionCategoryCodeName: 'Taxes', deductionCategoryTotalPeriodAmount: money(-700), deductionCategoryTotalYTDAmount: money(-15000) }],
    deductions: [
      { CodeName: 'Federal Income Tax   ', deductionCategoryCodeName: 'Taxes ', deductionAmount: money(-400), deductionYTDAmount: money(-9000) },
      { CodeName: 'Social Security Tax', deductionCategoryCodeName: 'Taxes', deductionAmount: money(-217), deductionYTDAmount: money(-4960) },
      { CodeName: 'Medicare Tax', deductionCategoryCodeName: 'Taxes', deductionAmount: money(-50.75), deductionYTDAmount: money(-1160) },
      { CodeName: 'XX State Income Tax', deductionCategoryCodeName: 'Taxes', deductionAmount: money(-120), deductionYTDAmount: money(-2500) },
      { CodeName: 'XX SDI Tax', deductionCategoryCodeName: 'Taxes', deductionYTDAmount: money(-100) },
      { CodeName: 'XX Paid Family Leave Ins', deductionCategoryCodeName: 'Taxes', deductionYTDAmount: money(-50) },
      { CodeName: 'XX SUI Tax', deductionCategoryCodeName: 'Taxes', deductionYTDAmount: money(-120) },
      { CodeName: 'City Wage Tax', deductionCategoryCodeName: 'Taxes', deductionYTDAmount: money(-30) },
      { CodeName: 'Medical  ', deductionCategoryCodeName: 'Benefits', deductionAmount: money(-75), deductionYTDAmount: money(-1800), preTaxIndicator: true },
      { CodeName: 'Ts Dental', deductionCategoryCodeName: 'Benefits', deductionAmount: money(-10), deductionYTDAmount: money(-400), preTaxIndicator: true },
      { CodeName: 'Ts Vision', deductionCategoryCodeName: 'Benefits', deductionYTDAmount: money(-200), preTaxIndicator: true },
      { CodeName: 'Life After Tax', deductionCategoryCodeName: 'Benefits', deductionYTDAmount: money(-90), preTaxIndicator: false },
      { CodeName: '401K', deductionCategoryCodeName: 'Retirement', deductionAmount: money(-300), deductionYTDAmount: money(-6000), preTaxIndicator: true },
      { CodeName: 'Roth', deductionCategoryCodeName: 'Retirement', deductionAmount: money(-150), deductionYTDAmount: money(-3000), preTaxIndicator: false },
      // no preTaxIndicator at all: a reimbursement is money paid to you, a checking line is never kept
      { CodeName: 'Reimbursement', deductionCategoryCodeName: 'Other', deductionYTDAmount: money(75) },
      { CodeName: 'Checking 1', deductionCategoryCodeName: 'Banking', deductionAmount: money(-2000), deductionYTDAmount: money(-44000) },
    ],
    memos: [{ nameCode: { codeValue: 'ER', shortName: 'Employer match' }, memoAmount: money(100), memoYTDAmount: money(2200) }],
    payDistributions: [{ distributionAmount: money(2000), accountNumber: '****9999' }],
    directDeposits: [{ accountNumber: '****9999' }],
  },
});
const w2Json = {
  workerTaxStatements: [
    { statementID: 'T1', statementName: 'W-2 2024', employerName: 'Made Up Inc', form: { code: 'W-2' }, jurisdiction: { code: 'FED', labelName: 'Federal' }, statementYear: { year: '2024' }, summaryAmount: { amountValue: 70000, currencyCode: 'USD', labelName: 'Wages, tips, other comp.' }, statementUri: { href: '/a' }, statementImageUri: { href: '/b' } },
    { statementID: 'T2', employerName: 'Made Up Inc', form: { code: 'W-2' }, jurisdiction: { code: 'FED', labelName: 'Federal' }, statementYear: { year: '2025' }, summaryAmount: { amountValue: '75,000.5', labelName: 'Wages, tips, other comp.' } },
    { statementID: 'T3', statementYear: { year: 'n/a' } },
  ],
};

test('only the four read shapes are allowed', () => {
  expect(workforceAllowed(payListUrl(W))).toBe(true);
  expect(workforceAllowed(statementUrl(href('S6'))!)).toBe(true);
  expect(workforceAllowed(taxStatementsUrl(W))).toBe(true);
  expect(payListUrl(W)).toBe(`${WORKFORCE_API}/payroll/v1/workers/${W}/pay-statements?adjustments=yes&numberoflastpaydates=160`);
  // another count, another path, another host, another method of the same API, a path that climbs out
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/${W}/pay-statements?adjustments=yes&numberoflastpaydates=5`)).toBe(false);
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/${W}/direct-deposits`)).toBe(false);
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/${W}/pay-statements/S6/image`)).toBe(false);
  expect(workforceAllowed(`https://evil.example/myadp_prefix/payroll/v1/workers/${W}/tax-statements`)).toBe(false);
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/${W}/tax-statements/T1`)).toBe(false);
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/${W}/tax-statements?x=1`)).toBe(false);
  expect(statementUrl('/payroll/v1/workers/../../hcm/x')).toBeNull();
  expect(statementUrl('/payroll/v1/workers/../pay-statements/x')).toBeNull();
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/../tax-statements`)).toBe(false);
  expect(workforceAllowed(`${WORKFORCE_API}/payroll/v1/workers/${W}/pay-statements/..`)).toBe(false);
  expect(statementUrl('https://evil.example/payroll/v1/workers/a/pay-statements/b')).toBeNull();
  // the PDF of a statement (owner 2026-12-26): exactly its images address
  const pdf = statementPdfUrl(image('S6'))!;
  expect([pdf, workforceAllowed(pdf), isStatementPdf(pdf)]).toEqual([`${WORKFORCE_API}${image('S6')}`, true, true]);
  [statementUrl(href('S6'))!, payListUrl(W), taxStatementsUrl(W)].forEach((url) => expect(isStatementPdf(url)).toBe(false));
  [`${image('S6')}/x`, `${image('S6')}?x=1`, `${href('S6')}/images`, `${href('S6')}/images/..`, `${href('S6')}/images/%2E%2e`, `${href('..')}/images/I`, `https://evil.example${image('S6')}`, `/x${image('S6')}`, `@evil.example${image('S6')}`, href('S6'), ''].forEach((path) => {
    expect([path, statementPdfUrl(path)]).toEqual([path, null]);
    expect([path, isStatementPdf(`${WORKFORCE_API}${path}`)]).toEqual([path, false]);
  });
});

test('the list: pay dates and addresses, broken lines left out; no list throws', () => {
  const items = parsePayList(listJson);
  expect(items.map((i) => i.payDate)).toEqual(['2026-11-27', '2026-11-13', '2025-12-26', '2025-12-26', '2025-12-12', '2024-12-27']);
  expect(items[3]!.adjustment).toBe(true);
  expect(() => parsePayList({ statements: [] })).toThrow('payStatements');
  expect(parsePayList({ payStatements: [] })).toEqual([]);
  expect(payDatesByYear(items)).toEqual({ '2026': { count: 2, last: '2026-11-27' }, '2025': { count: 2, last: '2025-12-26' }, '2024': { count: 1, last: '2024-12-27' } });
});

test('one statement a year: the newest; past years only when not read or changed', () => {
  const items = parsePayList(listJson);
  expect(statementsToRead(items).map((i) => i.href)).toEqual([href('S6'), href('S4'), href('S2')]);
  const kept = [{ year: '2026', readPayDate: '2026-11-13', deductions: [] }, { year: '2025', readPayDate: '2025-12-26', deductions: [] }, { year: '2024', readPayDate: '2024-12-20', deductions: [] }] as unknown as PayYear[];
  // the newest year always, 2025 unchanged, 2024 got a later statement (an adjustment)
  expect(statementsToRead(items, kept).map((i) => i.href)).toEqual([href('S6'), href('S2')]);
  // kept by a script that did not read the deduction lines: once more
  expect(statementsToRead(items, kept.map(({ deductions: _deductions, ...y }) => y)).map((i) => i.href)).toEqual([href('S6'), href('S4'), href('S2')]);
  expect(statementsToRead([])).toEqual([]);
});

test('a statement: YTD amounts by kind, names trimmed, deductions as sizes and by their names, Banking ignored', () => {
  const st = parseStatement(statementJson('2026-11-27', 80_000));
  expect(st).toEqual({
    payDate: '2026-11-27',
    wages: 80_000,
    taxes: { 'Federal Income Tax': 9_000, 'Social Security Tax': 4_960, 'Medicare Tax': 1_160, 'XX State Income Tax': 2_500, 'XX SDI Tax': 100, 'XX Paid Family Leave Ins': 50, 'XX SUI Tax': 120, 'City Wage Tax': 30 },
    pretax401k: 6_000,
    roth401k: 3_000,
    otherPretax: 2_400,
    deductions: [
      { category: 'Benefits', name: 'Medical', pretax: true, amount: 1_800 }, { category: 'Benefits', name: 'Ts Dental', pretax: true, amount: 400 }, { category: 'Benefits', name: 'Ts Vision', pretax: true, amount: 200 },
      { category: 'Benefits', name: 'Life After Tax', pretax: false, amount: 90 }, { category: 'Retirement', name: '401K', pretax: true, amount: 6_000 }, { category: 'Retirement', name: 'Roth', pretax: false, amount: 3_000 },
      { category: 'Other', name: 'Reimbursement', pretax: false, amount: -75 },
    ],
    // this paycheck alone
    period: {
      deductions: [{ category: 'Benefits', name: 'Medical', pretax: true, amount: 75 }, { category: 'Benefits', name: 'Ts Dental', pretax: true, amount: 10 }, { category: 'Retirement', name: '401K', pretax: true, amount: 300 }, { category: 'Retirement', name: 'Roth', pretax: false, amount: 150 }],
      gross: 3_500, pretax401k: 300, otherPretax: 85, taxes: { 'Federal Income Tax': 400, 'Social Security Tax': 217, 'Medicare Tax': 50.75, 'XX State Income Tax': 120 } },
  });
  expect(JSON.stringify(st)).not.toMatch(/Checking|9999|Employer/);
  const y = payYear(st, { count: 23, last: '2026-11-27' }, '2026-11-28T00:00:00.000Z');
  expect(y).toMatchObject({ year: '2026', lastPayDate: '2026-11-27', payDates: 23, readPayDate: '2026-11-27', federalTax: 9_000, socialSecurityTax: 4_960, medicareTax: 1_160, stateTax: 2_500, stateDisabilityTax: 100, familyLeaveTax: 50, stateUnemploymentTax: 120, otherTaxes: 30 });
  expect(() => parseStatement({})).toThrow('payStatement');
  expect(() => parseStatement({ payStatement: { payDate: '2026-11-27' } })).toThrow('gross pay YTD');
});

test('the deduction lines: no account number in a name, a line without one, the same line once, a line back at zero', () => {
  const line = (CodeName: string, category: string, ytd: number, amount: number, preTaxIndicator = false) => ({ CodeName, deductionCategoryCodeName: category, deductionAmount: money(amount), deductionYTDAmount: money(ytd), preTaxIndicator });
  const st = parseStatement({ payStatement: { payDate: '2026-11-27', grossPayAmount: money(1), grossPayYTDAmount: money(2), deductions: [
    line('Loan 123456', 'Loans', -20, -20), line('', 'Garnishment', -7, -7), line('', '', -1, 0), line('Medical', 'Benefits', -30, -10, true), line('Medical ', 'Benefits', -5, -5, true),
    line('Dental', 'Benefits', 0, 12, true), line('Checking', 'Direct Deposit', -9, -9), line('Net', 'Net Pay', -9, -9),
  ] } });
  expect(st.deductions.map((d) => [d.category, d.name, d.amount])).toEqual([['Loans', 'Loan …', 20], ['Garnishment', 'Garnishment', 7], ['', 'Unnamed', 1], ['Benefits', 'Medical', 35]]);
  // the dental money of the paychecks before is given back: nothing in the year, a minus on this paycheck
  expect(st.period.deductions.map((d) => [d.name, d.amount])).toEqual([['Loan …', 20], ['Garnishment', 7], ['Medical', 15], ['Dental', -12]]);
});

test('a tax given back on a paycheck is negative there; an additional line counts as its income tax', () => {
  const line = (CodeName: string, ytd: number, amount: number) => ({ CodeName, deductionCategoryCodeName: 'Taxes', deductionAmount: money(amount), deductionYTDAmount: money(ytd) });
  const st = parseStatement({ payStatement: { payDate: '2026-11-27', grossPayAmount: money(1), grossPayYTDAmount: money(2), deductions: [line('Federal Income Tax', -9000, 50)] } });
  expect(st.period.taxes).toEqual({ 'Federal Income Tax': -50 });
  const y = payYear({ ...st, taxes: { 'Federal Addl Tax': 10, 'Additional Medicare Tax': 5, 'State Extra Withholding': 3, 'City Wage Tax': 2 } }, undefined, 'T');
  expect(y).toMatchObject({ federalTax: 10, medicareTax: 5, stateTax: 3, otherTaxes: 2 });
  // a year kept by an older script, before the additional names were known
  const old = { ...y, taxes: { 'Federal Income Tax': 90, 'Federal Addl Tax': 10 }, federalTax: 90, medicareTax: 0, stateTax: 0, otherTaxes: 10 };
  expect(recolumn(old)).toEqual({ ...old, federalTax: 100, otherTaxes: 0 });
  const bare = { ...old, taxes: {} };
  expect(recolumn(bare)).toBe(bare);
});

/** a paycheck as ADP sends it: `ytd` and `per` the signs of money taken in the two amounts */
const signed = (payDate: string, n: number, ytd: number, per: number, extra: Array<[string, string, number, number]> = []) => {
  const lines: Array<[string, string, number, number]> = [['Federal Income Tax', 'Taxes', 400 * n, 400], ['Medical', 'Benefits', 75 * n, 75], ['401K', 'Retirement', 300 * n, 300], ['Loan', 'Other', 20 * n, 20], ['Reimbursement', 'Other', -5 * n, -5], ...extra];
  return { payStatement: {
    payDate, grossPayAmount: money(3_000), grossPayYTDAmount: money(3_000 * n), netPayAmount: money(3_000 - lines.reduce((sum, l) => sum + l[3], 0)),
    deductions: lines.map(([CodeName, deductionCategoryCodeName, y, p]) => ({ CodeName, deductionCategoryCodeName, deductionYTDAmount: money(ytd * y), deductionAmount: money(per * p), preTaxIndicator: /Benefits|Retirement/.test(deductionCategoryCodeName) }))
      .concat([{ CodeName: 'Checking', deductionCategoryCodeName: 'Banking', deductionYTDAmount: money(ytd * 9), deductionAmount: money(per * 9), preTaxIndicator: false }]),
  } };
};

test('the paycheck amounts are money taken whatever sign ADP gives them and their year', () => {
  ([[1, -1], [-1, 1], [-1, -1], [1, 1]] as const).forEach(([ytd, per]) => {
    const st = parseStatement(signed('2026-02-27', 2, ytd, per));
    expect(st.period).toMatchObject({ gross: 3_000, pretax401k: 300, otherPretax: 75, taxes: { 'Federal Income Tax': 400 } });
    expect(st.period.deductions.map((d) => [d.name, d.amount])).toEqual([['Medical', 75], ['401K', 300], ['Loan', 20], ['Reimbursement', -5]]);
    expect(st.deductions.map((d) => [d.name, d.amount])).toEqual([['Medical', 150], ['401K', 600], ['Loan', 40], ['Reimbursement', -10]]);
    // more tax given back than taken: still negative on this paycheck
    const refund = parseStatement(signed('2026-02-27', 2, ytd, per, [['State Income Tax', 'Taxes', 100, -900]]));
    expect(refund.period.taxes).toEqual({ 'Federal Income Tax': 400, 'State Income Tax': -900 });
  });
});

test('paychecks kept with a minus by the scripts 0.1.156 and 0.1.157 are turned back, their names read again', async () => {
  const good = parseStatement(signed('2026-01-30', 1, 1, -1));
  const year = payYear(good, { count: 1, last: '2026-01-30' }, 'T');
  const { deductions, ...amounts } = good.period;
  const right: WorkforceStore = { version: 1, at: 'T', years: [year], w2: [], statements: [{ payDate: '2026-01-30', order: 0, ...amounts, deductions }] };
  expect(parseWorkforceStore(JSON.stringify(right))).toEqual(right);
  const minus = { payDate: '2026-01-30', order: 0, gross: 3_000, pretax401k: -300, otherPretax: -75, taxes: { 'Federal Income Tax': -400 }, deductions };
  const { deductions: _names, ...bare } = year;
  const back = { ...right, years: [bare], statements: [{ payDate: '2026-01-30', order: 0, ...amounts }] };
  const kept = parseWorkforceStore(JSON.stringify({ ...right, statements: [minus] }));
  expect(kept).toEqual(back);
  expect(parseWorkforceStore(JSON.stringify(kept))).toEqual(back);
  expect(workforceFromRows([bare], [], 'T', [{ ...minus, deductions: undefined }])).toEqual(back);
  // the next read asks for it and keeps it right
  const list = { payStatements: [{ payDate: '2026-01-30', payDetailUri: { href: href('S1') } }] };
  const get = async (url: string): Promise<unknown> => (url === payListUrl(W) ? list : url === taxStatementsUrl(W) ? { workerTaxStatements: [] } : signed('2026-01-30', 1, 1, -1));
  expect((await readWorkforce(get, W, kept, 'T')).store).toEqual(right);
});

test('a kept year the statement list no longer reaches stays, and so do the pay dates of its oldest year (A-6)', async () => {
  const { store: first } = await readWorkforce(server(), W, null, 'T1');
  const old: WorkforceStore = { ...first, years: first.years.concat({ ...first.years[2]!, year: '2023', lastPayDate: '2023-12-29', readPayDate: '2023-12-29', payDates: 26 }).map((y) => (y.year === '2025' ? { ...y, payDates: 26 } : y)) };
  // the list now ends in December 2025
  const get = async (url: string): Promise<unknown> => (url === payListUrl(W) ? { payStatements: listJson.payStatements.slice(0, 4) } : server()(url));
  const { store } = await readWorkforce(get, W, old, 'T2');
  expect(store.years.map((y) => [y.year, y.payDates])).toEqual([['2026', 2], ['2025', 26], ['2024', 1], ['2023', 26]]);
  expect(store.years.slice(2)).toEqual(old.years.slice(2));
  expect(workforceNews(old, store)).toEqual({ payDates: 0, lastPayDate: '', w2: 0, years: [] });
});

test('the W-2 list: year, form, jurisdiction, amount and label; ids and the employer left out', () => {
  const w = parseW2(w2Json, 'T');
  expect(w).toEqual([
    { year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 75_000.5, label: 'Wages, tips, other comp.', asOf: 'T' },
    { year: '2024', form: 'W-2', jurisdiction: 'Federal', amount: 70_000, label: 'Wages, tips, other comp.', asOf: 'T' },
  ]);
  expect(JSON.stringify(w)).not.toMatch(/Made Up|T1|href/);
  expect(() => parseW2({}, 'T')).toThrow('workerTaxStatements');
});

const DAYS: Record<string, string> = { S6: '2026-11-27', S5: '2026-11-13', S4: '2025-12-26', S4A: '2025-12-26', S3: '2025-12-12', S2: '2024-12-27' };
/** answers the reads of JSON from the made-up JSON; `asked` collects the addresses, `broken` is a statement that fails */
const server = (asked: string[] = [], broken = '') => async (url: string): Promise<unknown> => {
  asked.push(url);
  if (url === payListUrl(W)) return listJson;
  if (url === taxStatementsUrl(W)) return w2Json;
  const sid = url.split('/').pop()!;
  if (sid === broken) throw new Error('boom');
  return statementJson(DAYS[sid]!, Number(DAYS[sid]!.slice(0, 4)) * 10);
};
const rowsOf = (s: WorkforceStore) => s.statements!.map((x) => `${x.payDate}|${x.order}`);

test('the whole read: list, the statements due, the W-2 list, through the given GET only', async () => {
  const asked: string[] = [];
  const get = server(asked);
  const { store, statements } = await readWorkforce(get, W, null, 'T1');
  expect(statements).toBe(6);
  expect(asked.length).toBe(8);
  // every statement of every year ADP lists
  expect(rowsOf(store)).toEqual(['2026-11-27|0', '2026-11-13|0', '2025-12-26|0', '2025-12-26|1', '2025-12-12|0', '2024-12-27|0']);
  expect(store.statements!.every((s) => s.gross === 3_500)).toBe(true);
  expect(JSON.stringify(store.statements)).not.toMatch(/href|pay-statements|FAKE|netPay|Checking|9999/);
  expect(asked.every(workforceAllowed)).toBe(true);
  expect(store.years.map((y) => [y.year, y.wages, y.payDates])).toEqual([['2026', 20_260, 2], ['2025', 20_250, 2], ['2024', 20_240, 1]]);
  expect(store.w2.length).toBe(2);
  // again: only the newest statement is read, the others kept
  asked.length = 0;
  const again = await readWorkforce(get, W, store, 'T2');
  expect(again.statements).toBe(1);
  expect(asked.length).toBe(3);
  expect(again.store.years.map((y) => y.asOf)).toEqual(['T2', 'T1', 'T1']);
  expect(sameWorkforce(store, again.store)).toBe(true);
  expect(sameWorkforce(store, { ...again.store, years: again.store.years.map((y, i) => (i ? y : { ...y, wages: 1 })) })).toBe(false);
  await expect(readWorkforce(get, '', null, 'T')).rejects.toThrow('worker id');
  // what a read brought, for the notice (owner 2026-12-07: "I want to see what was updated")
  const none = { payDates: 0, lastPayDate: '', w2: 0, years: [] };
  expect(workforceNews(store, again.store)).toEqual(none); // read again, nothing new
  expect(workforceNews(null, store)).toEqual({ payDates: 5, lastPayDate: '2026-11-27', w2: 2, years: [] }); // the first read: all new
  const y26 = store.years[0]!;
  const paid = { ...store, years: [{ ...y26, payDates: y26.payDates + 1, lastPayDate: '2026-12-11', wages: y26.wages + 1000 }, ...store.years.slice(1)] };
  expect(workforceNews(store, paid)).toEqual({ ...none, payDates: 1, lastPayDate: '2026-12-11' });
  const fixed = { ...store, years: store.years.map((y) => (y.year === '2025' ? { ...y, wages: y.wages + 1 } : y)), w2: store.w2.concat({ ...store.w2[0]!, form: 'W-2c' }) };
  expect(workforceNews(store, fixed)).toEqual({ ...none, w2: 1, years: ['2025'] });
});

test('the statements: at most the cap a run, the next run goes on', async () => {
  const first = await readWorkforce(server(), W, null, 'T', undefined, 1);
  expect(first.statements).toBe(4);
  expect(rowsOf(first.store)).toEqual(['2026-11-27|0', '2026-11-13|0', '2025-12-26|0', '2024-12-27|0']);
  const second = await readWorkforce(server(), W, first.store, 'T', undefined, 1);
  expect(second.statements).toBe(2);
  expect(rowsOf(second.store)).toEqual(['2026-11-27|0', '2026-11-13|0', '2025-12-26|0', '2025-12-26|1', '2024-12-27|0']);
});

test('a statement that fails ends the older ones of this run, the years and the W-2s stay read', async () => {
  const { store, statements } = await readWorkforce(server([], 'S5'), W, null, 'T');
  expect([store.years.length, store.w2.length, statements]).toEqual([3, 2, 3]);
  expect(rowsOf(store)).toEqual(['2026-11-27|0', '2025-12-26|0', '2024-12-27|0']);
});

test('a store of an older script: every year and paycheck is read again for its deduction names, no row is lost', async () => {
  const { store: now } = await readWorkforce(server(), W, null, 'T1');
  const bare = <T extends { deductions?: unknown }>({ deductions: _deductions, ...x }: T) => x;
  const old: WorkforceStore = { ...now, years: now.years.map(bare), statements: now.statements!.map(bare) };
  const all = rowsOf(now);
  const named = (s: WorkforceStore) => s.statements!.filter((x) => x.deductions).length;
  const first = await readWorkforce(server(), W, old, 'T2', undefined, 1);
  expect([first.statements, rowsOf(first.store), named(first.store)]).toEqual([4, all, 4]); // three years and one more paycheck
  expect(first.store.years.every((y) => y.deductions)).toBe(true);
  expect(workforceNews(old, first.store)).toEqual({ payDates: 0, lastPayDate: '', w2: 0, years: [] });
  // a statement that fails keeps its old row, also one of an earlier year; the newest one still fails the read
  const broken = await readWorkforce(server([], 'S5'), W, old, 'T2');
  expect(rowsOf(broken.store)).toEqual(all);
  expect(broken.store.statements![1]).toEqual(old.statements![1]!);
  const year = await readWorkforce(server([], 'S2'), W, old, 'T2');
  expect(year.store.years.map((y) => [y.year, !!y.deductions])).toEqual([['2026', true], ['2025', true], ['2024', false]]);
  await expect(readWorkforce(server([], 'S6'), W, old, 'T2')).rejects.toThrow('boom');
  let s = first.store;
  for (let i = 0; i < 2; i += 1) s = (await readWorkforce(server(), W, s, 'T3', undefined, 1)).store;
  expect(named(s)).toBe(6);
  expect((await readWorkforce(server(), W, s, 'T4')).statements).toBe(1);
  // the sheet: the deduction rows go back on their year and paycheck, also a paycheck read with none
  const none: WorkforceStore = { ...s, statements: s.statements!.map((x, i) => (i === 1 ? { ...x, deductions: [] } : x)) };
  expect(workforceFromRows(none.years.map(bare), none.w2, none.at, none.statements!.map(bare), deductionRows(none))).toEqual(none);
  expect(deductionRows(old)).toEqual([]);
});

test('the stored copy and the sheet rows read back', () => {
  const y = payYear(parseStatement(statementJson('2026-11-27', 80_000)), undefined, 'T');
  const store = { version: 1 as const, at: 'T', years: [y], w2: [] };
  expect(parseWorkforceStore(JSON.stringify(store))).toEqual(store);
  expect(parseWorkforceStore('junk')).toBeNull();
  expect(parseWorkforceStore(JSON.stringify({ version: 2 }))).toBeNull();
  expect(workforceFromRows([y], [], 'T')).toEqual(store);
  expect(workforceFromRows([], [], 'T')).toBeNull();
  const row = { payDate: '2026-11-27', order: 0, gross: 3_500, pretax401k: 300, otherPretax: 85, taxes: { 'Federal Income Tax': 400 } };
  expect(parseWorkforceStore(JSON.stringify({ ...store, statements: [row, { payDate: 'junk' }] }))).toEqual({ ...store, statements: [row] });
  expect(workforceFromRows([y], [], 'T', [row])).toEqual({ ...store, statements: [row] });
  expect(sameWorkforce(store, { ...store, statements: [row] })).toBe(false);
  expect(payOfYear(store, '2026')).toBe(y);
  expect(payOfYear(store, '2025')).toBeNull();
  expect(payOfYear(null, '2026')).toBeNull();
});

// the PDFs (owner 2026-12-26): the same list, every statement with its image
const withPdfs = { payStatements: listJson.payStatements.map((s) => ({ ...s, statementImageUri: { href: `${s.payDetailUri.href}/images/I1` } })) };
const listed = async (url: string): Promise<unknown> => (url === payListUrl(W) ? withPdfs : server()(url));
const SLIP = slipPdf(slipPage('Federal: Standard Withholding Table,$50 Extra', 'NJ: Table B'));
/** answers the PDFs; `bad`: the statements whose PDF fails with `err` */
const pdfs = (asked: string[], bad: string[] = [], err: Error = new Error('no PDF')) => async (url: string): Promise<Uint8Array> => {
  const sid = url.split('/pay-statements/')[1]!.split('/')[0]!;
  asked.push(sid);
  if (bad.includes(sid)) throw err;
  return SLIP;
};
const slips = (s: WorkforceStore) => s.statements!.map((x) => x.federalExtra);
const DAY1 = '2026-11-28T10:00:00.000Z';
const DAY2 = '2026-11-29T10:00:00.000Z';

test('the PDFs: each read once, the newest first, only the two numbers kept; the newest paycheck read again keeps its own', async () => {
  const asked: string[] = [];
  const first = await readWorkforce(listed, W, null, DAY1, undefined, 30, pdfs(asked));
  expect([asked, first.pdfs, first.statements]).toEqual([['S6', 'S5', 'S4', 'S4A', 'S3', 'S2'], 6, 6]);
  expect(first.store.statements!.every((s) => s.federalExtra === 50 && s.stateExtra === 0)).toBe(true);
  expect(JSON.stringify(first.store)).not.toMatch(/Demo|Bank|images|FAKE/);
  const again = await readWorkforce(listed, W, parseWorkforceStore(JSON.stringify(first.store)), DAY2, undefined, 30, pdfs(asked));
  expect([again.pdfs, sameWorkforce(first.store, again.store)]).toEqual([0, true]);
  // without the getter, or a list without images, none is asked and the amounts stay
  expect((await readWorkforce(server(), W, null, DAY1, undefined, 30, pdfs(asked))).pdfs).toBe(0);
  expect(slips((await readWorkforce(listed, W, first.store, DAY2)).store)).toEqual(slips(first.store));
});

test('the PDFs count in the cap of a run and the next runs go on', async () => {
  const asked: string[] = [];
  let kept: WorkforceStore | null = null;
  const runs: number[][] = [];
  for (let i = 0; i < 4; i += 1) {
    const r = await readWorkforce(listed, W, kept, DAY1, undefined, 4, pdfs(asked));
    runs.push([r.statements, r.pdfs]);
    kept = r.store;
  }
  // 3 statements of the years come first, over the cap; then at most 4 requests a run
  expect(runs).toEqual([[4, 3], [3, 2], [1, 1], [1, 0]]);
  expect([asked, slips(kept!)]).toEqual([['S6', 'S5', 'S4', 'S4A', 'S3', 'S2'], [50, 50, 50, 50, 50, 50]]);
});

test('a PDF that fails keeps the amounts of its paycheck and is asked again on another day; three failures or an ended session end the PDFs of a run', async () => {
  const asked: string[] = [];
  const first = await readWorkforce(listed, W, null, DAY1, undefined, 30, pdfs(asked, ['S5']));
  expect([slips(first.store), first.store.statements![1]!.gross]).toEqual([[50, undefined, 50, 50, 50, 50], 3_500]);
  expect((await readWorkforce(listed, W, first.store, DAY1, undefined, 30, pdfs(asked))).pdfs).toBe(0);
  const next = await readWorkforce(listed, W, first.store, DAY2, undefined, 30, pdfs(asked));
  expect([next.pdfs, slips(next.store)[1], 'slipTried' in next.store.statements![1]!]).toEqual([1, 50, false]);
  expect((await readWorkforce(listed, W, null, DAY1, undefined, 30, pdfs([], ['S6', 'S5', 'S4', 'S4A', 'S3', 'S2']))).pdfs).toBe(3);
  const out = await readWorkforce(listed, W, null, DAY1, undefined, 30, pdfs([], ['S6'], new WorkforceSignedOut()));
  expect([out.pdfs, out.store.statements!.length]).toEqual([1, 6]);
});

test('a PDF that is not understood is unknown and not asked again; the sheet gets no note of it', async () => {
  const asked: string[] = [];
  const odd = async (url: string) => { asked.push(url); return slipPdf([]); };
  const first = await readWorkforce(listed, W, null, DAY1, undefined, 30, odd);
  expect([asked.length, first.store.statements![0]!.federalExtra, first.store.statements![0]!.stateExtra]).toEqual([6, null, null]);
  expect((await readWorkforce(listed, W, first.store, DAY2, undefined, 30, odd)).pdfs).toBe(0);
  expect(Object.keys(sheetStatements(first.store.statements)[0]!)).not.toContain('slipVersion');
  // a PDF an older version of the reading did not understand is read once more, one it did is not
  const older = { ...first.store, statements: first.store.statements!.map((s, i) => ({ ...s, slipVersion: 0, ...(i ? {} : { federalExtra: 0, stateExtra: 0 }) })) };
  expect((await readWorkforce(listed, W, older, DAY2, undefined, 30, odd)).pdfs).toBe(5);
});

test("a paycheck ADP's list no longer reaches stays with its amounts; one taken back inside the list goes", async () => {
  const { store } = await readWorkforce(listed, W, null, DAY1, undefined, 30, pdfs([]));
  // the list now ends with the first of the two statements of December 26, 2025, and November 13 is gone from inside it
  const short = async (url: string): Promise<unknown> => (url === payListUrl(W) ? { payStatements: [withPdfs.payStatements[0], withPdfs.payStatements[2]] } : server()(url));
  const next = await readWorkforce(short, W, store, DAY2, undefined, 30, pdfs([]));
  expect(rowsOf(next.store)).toEqual(['2026-11-27|0', '2025-12-26|0', '2025-12-26|1', '2025-12-12|0', '2024-12-27|0']);
  expect(slips(next.store)).toEqual([50, 50, 50, 50, 50]);
  const none = async (url: string): Promise<unknown> => (url === payListUrl(W) ? { payStatements: [] } : server()(url));
  expect((await readWorkforce(none, W, store, DAY2)).store.statements).toEqual(store.statements);
});

test('75 statements of four years: the first fill takes five runs, four when the two newest years are kept, a normal day no PDF', async () => {
  const days = (y: string, n: number) => Array.from({ length: n }, (_, i) => `${y}-${String(12 - Math.floor(i / 2) % 12).padStart(2, '0')}-${String(28 - i).padStart(2, '0')}`).sort().reverse();
  const all = days('2026', 24).concat(days('2025', 26), days('2024', 24), days('2023', 1));
  const list = { payStatements: all.map((payDate, i) => ({ payDate, payDetailUri: { href: href(`N${i}`) }, statementImageUri: { href: image(`N${i}`) } })) };
  const get = async (url: string): Promise<unknown> => (url === payListUrl(W) ? list : url === taxStatementsUrl(W) ? w2Json : statementJson(all[Number(url.split('/N').pop())]!, 10_000));
  const fill = async (kept: WorkforceStore | null) => {
    const runs: number[] = []; // requests of each run: the list, the W-2s, the statements and the PDFs
    let store = kept;
    for (;;) {
      const r = await readWorkforce(get, W, store, DAY1, undefined, undefined, pdfs([]));
      store = r.store;
      if (r.pdfs === 0) return { runs, store, idle: 2 + r.statements };
      runs.push(2 + r.statements + r.pdfs);
    }
  };
  const fresh = await fill(null);
  expect([fresh.runs, fresh.idle, fresh.store.statements!.filter((s) => s.federalExtra === 50).length]).toEqual([[36, 33, 33, 33, 29], 3, 75]);
  const bare = fresh.store.statements!.filter((s) => s.payDate >= '2025').map(({ federalExtra: _f, stateExtra: _s, slipVersion: _v, ...s }) => s);
  expect((await fill({ ...fresh.store, statements: bare })).runs).toEqual([33, 33, 33, 13]);
});
