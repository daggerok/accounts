/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { AUTH_WAIT, NoPriceDay, SiteTrouble, adpFlows, errorText, noPriceDay, priced, adpHoldings, adpIn, adpSeries, parseWindow, adpStoreFromRows, adpTotals, FIRST_MONTH, SessionEnded, earliestDay, hiddenFields, historyFields, isoDay, kindOf, lastPriceDay, num, parseAdpStore, parseHistory, readAdpHistory, replaceFrom, startOf, usDay, type AdpStore, type AdpTxn } from './mykplan';

// made-up funds and amounts in the page's shape: 12 cells a row, the fund on the first row of its block
const row = (fund: string, date: string, pay: string, type: string, units: string, price: string, amount: string) =>
  `<tr><td></td><td>${fund}</td><td></td><td>${date}</td><td></td><td>${pay}</td><td></td><td>${type}</td><td>${units}</td><td>${price}</td><td>${amount}</td><td></td></tr>`;
const page = (rows: string[]) => `<html><body><table><tr><td></td><td>Investment Fund</td><td></td><td>Activity Date</td><td></td><td>Pay Check Date</td><td></td><td>Transaction Type</td><td>Unit/Share Balance</td><td>Price</td><td>Amount</td><td></td></tr>${rows.join('')}</table></body></html>`;
const OCT = page([
  row('DEMO INDEX FUND', '10/1/2026', '', 'Beginning Balance', '100.000', '20.0000', '$2,000.00'),
  row('', '10/9/2026', '10/09/2026', 'Contribution - Employee Roth 401k', '2.500', '20.0000', '$50.00'),
  row('', '10/9/2026', '10/09/2026', 'Contribution - Employer Match w/vesting', '1.250', '20.0000', '$25.00'),
  row('', '10/15/2026', '', 'Dividends and Earnings', '0.100', '21.0000', '$2.10'),
  row('', '10/20/2026', '', 'Transfer Out', '(1.000)', '21.0000', '($21.00)'),
  row('', '10/31/2026', '', 'Market Value Change', '', '', '$10.00'),
  row('', '10/31/2026', '', 'Ending Balance', '102.850', '21.0000', '$2,066.10'),
  row('OTHER DEMO FUND', '10/20/2026', '', 'Transfer In', '2.000', '10.5000', '$21.00'),
]);

test('the history table of one window: rows with kind and source, the balance lines left out', () => {
  const rows = parseHistory(OCT)!;
  expect(rows.map((r) => [r.fund, r.date, r.kind, r.source, r.net])).toEqual([
    ['DEMO INDEX FUND', '2026-10-09', 'contribution', 'roth', 50],
    ['DEMO INDEX FUND', '2026-10-09', 'contribution', 'match', 25],
    ['DEMO INDEX FUND', '2026-10-15', 'dividend', '', 2.1],
    ['DEMO INDEX FUND', '2026-10-20', 'transferOut', '', -21],
    ['OTHER DEMO FUND', '2026-10-20', 'transferIn', '', 21],
  ]);
  expect(rows[0]).toMatchObject({ payDate: '2026-10-09', type: 'Contribution - Employee Roth 401k', quantity: 2.5, price: 20 });
  expect(rows[3]!.quantity).toBe(-1);
  expect(parseHistory('<html><body>no activity</body></html>')).toBeNull();
});

test('the history read back from the sheet, and what rows add up to', () => {
  const rows = parseHistory(OCT)!;
  const store = adpStoreFromRows(rows.slice().reverse(), 'at')!;
  expect(store.rows[0]!.date).toBe('2026-10-09');
  expect(store.through).toBe('2026-10-20');
  expect(adpStoreFromRows([], 'at')).toBeNull();
  // empty cells of the sheet come back missing: plain empty values, never undefined
  const back = adpStoreFromRows([{ date: '2026-10-15', fund: 'F', type: 'Dividends and Earnings', kind: 'dividend', net: 2.1 }], 'at')!;
  expect(back.rows[0]).toEqual({ date: '2026-10-15', payDate: '', fund: 'F', type: 'Dividends and Earnings', kind: 'dividend', source: '', quantity: 0, price: 0, net: 2.1 });
  expect(adpTotals(rows)).toEqual({ mine: 50, employer: 25, dividends: 2.1 });
});

test('words, days and numbers of the site', () => {
  expect(kindOf('Contribution - Employee Before-Tax')).toEqual({ kind: 'contribution', source: 'pretax' });
  expect(kindOf('Contribution - Employer Qualified NEC')).toEqual({ kind: 'contribution', source: 'nec' });
  expect(kindOf('Ending Balance')).toBeNull();
  expect(kindOf('Something New')).toEqual({ kind: 'other', source: '' });
  expect(isoDay('1/2/2026')).toBe('2026-01-02');
  expect(isoDay('')).toBe('');
  expect(usDay('2026-01-02')).toBe('01/02/2026');
  expect(num('$1,234.56')).toBe(1234.56);
  expect(num('(12.30)')).toBe(-12.3);
  expect(num('')).toBeNaN();
  expect(lastPriceDay('<p>The ending date must be prior to or equal to the last price date: 11/27/2026</p>')).toBe('2026-11-27');
  expect(historyFields('2026-10-01', '2026-10-31')['_ctl0:PageContent:TextBoxEndDate']).toBe('10/31/2026');
  expect(hiddenFields('<input type="hidden" name="__VIEWSTATE" value="a&amp;b"><input type="text" name="x" value="y">')).toEqual({ __VIEWSTATE: 'a&b' });
});

test('a read starts at the plan start, later one month before the last day read', () => {
  expect(startOf(null)).toBe(FIRST_MONTH);
  const s: AdpStore = { version: 1, at: 'x', through: '2026-11-27', rows: [], balances: [{ date: '2026-10-31', fund: 'F', quantity: 1, price: 1, value: 1 }] };
  expect(startOf(s)).toBe('2026-10-01');
  expect(startOf({ ...s, through: '2023-05-20' })).toBe(FIRST_MONTH);
  const a = { date: '2026-09-30', payDate: '', fund: 'F', type: 't', kind: 'dividend' as const, source: '' as const, quantity: 0, price: 0, net: 1 };
  expect(replaceFrom([a, { ...a, date: '2026-10-05' }], '2026-10-01', [{ ...a, date: '2026-10-09' }]).map((r) => r.date)).toEqual(['2026-09-30', '2026-10-09']);
});

test('reading the months: an end after the last price day is asked again up to it, a sign-in page stops', async () => {
  const asked: string[] = [];
  const post = async (from: string, to: string) => {
    asked.push(`${from}..${to}`);
    if (to > '2026-11-27') return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorP.aspx', html: 'The ending date must be prior to or equal to the last price date: 11/27/2026' };
    return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: from === '2026-10-01' ? OCT : page([]) };
  };
  const before: AdpStore = { version: 1, at: 'x', through: '2026-11-20', balances: [{ date: '2026-10-31', fund: 'F', quantity: 1, price: 1, value: 1 }], rows: [{ date: '2026-09-15', payDate: '', fund: 'F', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 }] };
  const { store, months } = await readAdpHistory(before, '2026-11-30', post, () => 'now');
  expect(asked).toEqual(['2026-10-01..2026-10-31', '2026-11-01..2026-11-30', '2026-11-01..2026-11-27']);
  expect(months).toBe(2);
  expect(store.through).toBe('2026-11-27');
  expect(store.rows.length).toBe(6); // the September row kept, five from October
  // before the plan's first day: the month before is skipped, the first one starts on that day
  const early: string[] = [];
  const first = await readAdpHistory(null, '2023-06-10', async (from, to) => {
    early.push(`${from}..${to}`);
    if (from < '2023-05-12') return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorP.aspx', html: 'The start date can be no earlier than 5/12/2023. To continue, ...' };
    return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: page([]) };
  }, () => 'now');
  expect(early).toEqual(['2023-05-01..2023-05-31', '2023-05-12..2023-05-31', '2023-06-01..2023-06-10']);
  expect(first.store.through).toBe('2023-06-10');
  expect(earliestDay('The start date can be no earlier than 5/12/2023.')).toBe('2023-05-12');
  await expect(readAdpHistory(null, '2023-05-20', async () => ({ url: 'https://online.adp.com/signin/v1/', html: '' }))).rejects.toBeInstanceOf(SessionEnded);
  expect(parseAdpStore(JSON.stringify(store))?.rows.length).toBe(6);
  expect(parseAdpStore('{"version":2}')).toBeNull();
  // a cached copy with missing fields is cleaned
  expect(parseAdpStore(JSON.stringify({ version: 1, at: 'x', through: 'y', rows: [{ date: '2026-10-15', net: 1 }] }))!.rows[0]).toMatchObject({ source: '', payDate: '', fund: '', type: '' });
});

test('an SSO page or a month without the table never replaces stored rows', async () => {
  const stored: AdpStore = { version: 1, at: 'x', through: '2026-11-20', rows: [{ date: '2026-10-09', payDate: '', fund: 'F', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 }] };
  const hold = '<html><body>This page is used to hold your data while you are being authorized for your request.</body></html>';
  await expect(readAdpHistory(stored, '2026-11-30', async () => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistory.aspx', html: hold }))).rejects.toBeInstanceOf(SessionEnded);
  await expect(readAdpHistory(stored, '2026-11-30', async () => ({ url: 'x', html: '<html><head><title>Federation Redirector</title></head></html>' }))).rejects.toBeInstanceOf(SessionEnded);
  // a page with neither the table nor an error, while rows are stored: an error, not an empty month
  await expect(readAdpHistory(stored, '2026-11-30', async () => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: '<html><body>?</body></html>' }))).rejects.toThrow('without the history table');
  expect(AUTH_WAIT.test(hold)).toBe(true);
});

test('the ending balances of each window make the value of the plan over time', async () => {
  expect(parseWindow(OCT)!.ends).toEqual([{ fund: 'DEMO INDEX FUND', quantity: 102.85, price: 21, value: 2066.1 }]);
  const post = async (from: string, to: string) => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: from === '2026-10-01' ? OCT : page([row('DEMO INDEX FUND', `${to.slice(5, 7)}/1/${to.slice(0, 4)}`, '', 'Ending Balance', '103.000', '22.0000', '$2,266.00')]) });
  const { store } = await readAdpHistory(null, '2026-11-20', async (from, to) => (from < '2026-10-01' ? { url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: page([]) } : post(from, to)), () => 'now');
  expect(adpSeries(store).slice(-2)).toEqual([{ date: '2026-10-31', value: 2066.1 }, { date: '2026-11-20', value: 2266 }]);
  expect(adpHoldings(store)).toEqual([{ date: '2026-11-20', fund: 'DEMO INDEX FUND', quantity: 103, price: 22, value: 2266 }]);
  // a store from before the balances is read again from the start
  expect(startOf({ version: 1, at: 'x', through: '2026-11-27', rows: [] })).toBe(FIRST_MONTH);
  expect(startOf({ ...store, through: '2026-11-27' })).toBe('2026-10-01');
  expect(adpIn(parseHistory(OCT)!, '2026-10-01', '2026-10-31')).toEqual({ roth: 50, pretax: 0, employer: 25, dividends: 2.1 });
  expect(adpStoreFromRows(parseHistory(OCT)!, 'at', [{ date: '2026-10-31', fund: 'F', value: 1 }])!.balances).toEqual([{ date: '2026-10-31', fund: 'F', quantity: 0, price: 0, value: 1 }]);
});

test('months before the first activity have no table, also when the whole history is read again', async () => {
  // stored rows from October, no balances yet: the read starts at the plan's first month again
  const stored: AdpStore = { version: 1, at: 'x', through: '2026-11-20', rows: [{ date: '2026-10-09', payDate: '', fund: 'F', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 }] };
  const { store } = await readAdpHistory(stored, '2026-11-20', async (from, to) => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: from >= '2026-10-01' ? (from === '2026-10-01' ? OCT : page([row('DEMO INDEX FUND', '11/1/2026', '', 'Ending Balance', '103.000', '22.0000', '$2,266.00')])) : '<html><body>No activity</body></html>' }), () => 'now');
  expect(store.rows.length).toBe(5); // October's five rows, the empty months before skipped
  expect(store.balances!.map((b) => b.date)).toEqual(['2026-10-31', '2026-11-20']);
  // a month with stored rows that answers without the table is still an error
  await expect(readAdpHistory(stored, '2026-11-20', async (from) => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: from === '2026-10-01' ? '<html><body>?</body></html>' : '<html><body>No activity</body></html>' }))).rejects.toThrow('without the history table for 2026-10-01');
});

test('the flows of the 401k are the money in and out, not what it earned', () => {
  // made-up rows: a contribution, a move between funds (both sides), a dividend, a fee, a withdrawal
  const row = (kind: AdpTxn['kind'], net: number) => ({ date: '2026-01-15', payDate: '', fund: 'F', type: '', kind, source: '' as const, quantity: 0, price: 0, net });
  const flows = adpFlows([row('contribution', 100), row('transferOut', -40), row('transferIn', 40), row('dividend', 5), row('fee', -1), row('withdrawal', -30)]);
  expect(flows.map((f) => f.net)).toEqual([100, -40, 40, -30]);
});

test('an error page with no date rule is asked once more; twice in a row says what the page said', async () => {
  const ERR = 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorPage.aspx';
  const OK = 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx';
  // the read starts in October (the last month end kept is Oct 31)
  const before: AdpStore = { version: 1, at: 'x', through: '2026-10-31', balances: [{ date: '2026-10-31', fund: 'F', quantity: 1, price: 1, value: 1 }], rows: [] };
  // made-up error page of the site
  const bad = '<html><head><script>x()</script></head><body><h1>Oops</h1><p>An unexpected error has occurred. Please try again later.</p></body></html>';
  const asked: string[] = [];
  await readAdpHistory(before, '2026-10-31', async (from, to) => {
    asked.push(`${from}..${to}`);
    return asked.length === 1 ? { url: ERR, html: bad } : { url: OK, html: from === '2026-10-01' ? OCT : page([]) };
  }, () => 'now');
  // the first window asked twice (the error, then its answer), the read went on
  expect(asked[0]).toBe(asked[1]!);
  expect(asked[asked.length - 1]).toBe('2026-10-01..2026-10-31');
  await expect(readAdpHistory(before, '2026-10-31', async () => ({ url: ERR, html: bad }), () => 'now')).rejects.toThrow('An unexpected error has occurred.');
  expect(errorText('<body><p>Just a page</p></body>')).toBe('Just a page');
  // an error page about the session is the end of the session: the tab signs in again and reads on
  const gone = '<html><body><p>Your session has expired. Please log in again.</p></body></html>';
  await expect(readAdpHistory(before, '2026-10-31', async () => ({ url: ERR, html: gone }), () => 'now')).rejects.toBeInstanceOf(SessionEnded);
});

test('no last price day on the site for now: the read waits, nothing is replaced', async () => {
  // the words seen live 2026-11-30 (the date left empty), in the page's heading
  const empty = '<html><body><h2>The ending date must be prior to or equal to the last price date: . 12:00:00 AM.</h2></body></html>';
  expect(noPriceDay(empty)).toBe(true);
  expect(noPriceDay('<h2>The ending date must be prior to or equal to the last price date: 11/27/2026</h2>')).toBe(false);
  expect(noPriceDay('<p>An unexpected error has occurred.</p>')).toBe(false);
  const before: AdpStore = { version: 1, at: 'x', through: '2026-10-31', balances: [{ date: '2026-10-31', fund: 'F', quantity: 1, price: 1, value: 1 }], rows: [] };
  await expect(readAdpHistory(before, '2026-11-30', async () => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorP.aspx', html: empty }), () => 'now')).rejects.toBeInstanceOf(NoPriceDay);
});

test("mykplan's own trouble page (GlobalError.aspx) is asked once more, then the read waits", async () => {
  const before: AdpStore = { version: 1, at: 'x', through: '2026-10-31', balances: [{ date: '2026-10-31', fund: 'F', quantity: 1, price: 1, value: 1 }], rows: [] };
  const url = 'https://mykplan.adp.com/participantsecure_net/GlobalError.aspx?aspxerrorpath=/ParticipantSecure_Net/TransactionHistory.aspx';
  let n = 0;
  await expect(readAdpHistory(before, '2026-10-31', async () => { n++; return { url, html: '<p>An error occurred while processing this request.</p>' }; }, () => 'now')).rejects.toBeInstanceOf(SiteTrouble);
  expect(n).toBe(2);
});

test('a day mykplan has not priced yet (units, price 0, $0) is not a balance, a fund sold out is', async () => {
  expect(priced({ quantity: 10, price: 0 })).toBe(false);
  expect(priced({ quantity: 10, price: 13.08 })).toBe(true);
  expect(priced({ quantity: 0, price: 0 })).toBe(true);
  // the page: the 12/2 window ends with the units and no price, the Market Value Change takes the whole balance
  const DEC = page([
    row('DEMO INDEX FUND', '12/1/2026', '', 'Beginning Balance', '100.000', '20.0000', '$2,000.00'),
    row('', '12/1/2026', '11/27/2026', 'Contribution - Employee Roth 401k', '2.500', '20.0000', '$50.00'),
    row('', '12/2/2026', '', 'Market Value Change', '0.0000', '0.000000', '($2,050.00)'),
    row('', '12/2/2026', '', 'Ending Balance', '102.500', '0.000000', '$0.00'),
  ]);
  expect(parseWindow(DEC)!.ends).toEqual([]);
  expect(parseWindow(DEC)!.rows.map((r) => r.type)).toEqual(['Contribution - Employee Roth 401k']);
  // the sheet and the cached store written before this fix: the line keeps its last priced day
  const nov = { date: '2026-11-30', fund: 'F', quantity: 100, price: 20, value: 2000 };
  const bad = { date: '2026-12-02', fund: 'F', quantity: 102.5, price: 0, value: 0 };
  const rows = parseHistory(DEC)!;
  const fromSheet = adpStoreFromRows(rows, 'at', [nov, bad])!;
  expect(fromSheet.balances).toEqual([nov]);
  expect(adpSeries(fromSheet).slice(-1)).toEqual([{ date: '2026-11-30', value: 2000 }]);
  expect(adpHoldings(fromSheet)).toEqual([nov]);
  expect(parseAdpStore({ version: 1, at: 'x', through: '2026-12-02', rows, balances: [nov, bad] })!.balances).toEqual([nov]);
});

test('the plan value starts at $0 the day before the first money came in', () => {
  const r = (date: string, kind: AdpTxn['kind']): AdpTxn => ({ date, payDate: '', fund: 'F', type: '', kind, source: '', quantity: 1, price: 1, net: 100 });
  const store: AdpStore = { version: 1, at: 'x', through: '2023-08-31', rows: [r('2023-07-18', 'contribution'), r('2023-07-05', 'contribution')], balances: [{ date: '2023-07-31', fund: 'F', quantity: 2, price: 100.5, value: 201 }] };
  expect(adpSeries(store)).toEqual([{ date: '2023-07-04', value: 0 }, { date: '2023-07-31', value: 201 }]);
  // no money row before the first balance (a history read from the middle): no zero
  expect(adpSeries({ ...store, rows: [r('2023-08-05', 'contribution')] })).toEqual([{ date: '2023-07-31', value: 201 }]);
  expect(adpSeries({ ...store, balances: [] })).toEqual([]);
});
