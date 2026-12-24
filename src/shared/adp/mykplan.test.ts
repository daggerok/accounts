/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { AUTH_WAIT, NoPriceDay, SiteTrouble, adpFlows, mergeDays, weekday, errorText, noPriceDay, priced, adpHoldings, adpIn, adpSeries, adpStoreFromRows, adpTotals, FIRST_MONTH, SessionEnded, earliestDay, hiddenFields, historyFields, isoDay, kindOf, lastPriceDay, num, parseAdpStore, parseWindow, readAdpHistory, replaceFrom, startOf, usDay, type AdpStore, type AdpTxn } from './mykplan';

// made-up funds and amounts in the page's shape: 12 cells a row, the fund on the first row of its block
import { page, row } from '../fixtures/mykplan-pages';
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

// a quiet month: the balance lines and nothing else; before the first activity the page has no table at all
const QUIET = page([row('DEMO INDEX FUND', '11/1/2026', '', 'Beginning Balance', '100.000', '20.0000', '$2,000.00'), row('', '11/30/2026', '', 'Ending Balance', '100.000', '20.0000', '$2,000.00')]);
const NO_TABLE = '<html><body>No activity in this period</body></html>';

test('the history table of one window: rows with kind and source, the balance lines left out', () => {
  const rows = parseWindow(OCT)!.rows;
  expect(rows.map((r) => [r.fund, r.date, r.kind, r.source, r.net])).toEqual([
    ['DEMO INDEX FUND', '2026-10-09', 'contribution', 'roth', 50],
    ['DEMO INDEX FUND', '2026-10-09', 'contribution', 'match', 25],
    ['DEMO INDEX FUND', '2026-10-15', 'dividend', '', 2.1],
    ['DEMO INDEX FUND', '2026-10-20', 'transferOut', '', -21],
    ['OTHER DEMO FUND', '2026-10-20', 'transferIn', '', 21],
  ]);
  expect(rows[0]).toMatchObject({ payDate: '2026-10-09', type: 'Contribution - Employee Roth 401k', quantity: 2.5, price: 20 });
  expect(rows[3]!.quantity).toBe(-1);
  expect(parseWindow('<html><body>no activity</body></html>')).toBeNull();
});

test('the history read back from the sheet, and what rows add up to', () => {
  const rows = parseWindow(OCT)!.rows;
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
    return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: from === '2026-10-01' ? OCT : QUIET };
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
    return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: NO_TABLE };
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
  const { store } = await readAdpHistory(null, '2026-11-20', async (from, to) => (from < '2026-10-01' ? { url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html: NO_TABLE } : post(from, to)), () => 'now');
  expect(adpSeries(store).slice(-2)).toEqual([{ date: '2026-10-31', value: 2066.1 }, { date: '2026-11-20', value: 2266 }]);
  expect(adpHoldings(store)).toEqual([{ date: '2026-11-20', fund: 'DEMO INDEX FUND', quantity: 103, price: 22, value: 2266 }]);
  // a store from before the balances is read again from the start
  expect(startOf({ version: 1, at: 'x', through: '2026-11-27', rows: [] })).toBe(FIRST_MONTH);
  expect(startOf({ ...store, through: '2026-11-27' })).toBe('2026-10-01');
  expect(adpIn(parseWindow(OCT)!.rows, '2026-10-01', '2026-10-31')).toEqual({ roth: 50, pretax: 0, employer: 25, dividends: 2.1 });
  expect(adpStoreFromRows(parseWindow(OCT)!.rows, 'at', [{ date: '2026-10-31', fund: 'F', value: 1 }])!.balances).toEqual([{ date: '2026-10-31', fund: 'F', quantity: 0, price: 0, value: 1 }]);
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
    return asked.length === 1 ? { url: ERR, html: bad } : { url: OK, html: from === '2026-10-01' ? OCT : QUIET };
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

test('the history error page "attempting to retrieve" is the site\'s trouble: asked once more, then the read waits', async () => {
  const before: AdpStore = { version: 1, at: 'x', through: '2026-10-31', balances: [{ date: '2026-10-31', fund: 'F', quantity: 1, price: 1, value: 1 }], rows: [] };
  const url = 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorP.aspx';
  const html = '<body><div>Ok</div>\n<p>An error occurred while attempting to retrieve your\n transaction history.</p></body>';
  let n = 0;
  await expect(readAdpHistory(before, '2026-10-31', async () => { n++; return { url, html }; }, () => 'now')).rejects.toBeInstanceOf(SiteTrouble);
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
  const rows = parseWindow(DEC)!.rows;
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

test('the daily balances: the hourly read keeps its last price day, month ends that fall on a weekend stay monthly', async () => {
  // made-up fund, units and prices; 2026-10-31 is a Saturday, 2026-11-27 a Friday, 2026-11-29 a Sunday
  expect([weekday('2026-11-27'), weekday('2026-11-28'), weekday('2026-11-29'), weekday('2026-11-30')]).toEqual([true, false, false, true]);
  const ending = (us: string, units: string, price: string, amount: string) => page([row('DEMO INDEX FUND', us, '', 'Ending Balance', units, price, amount)]);
  const ok = (html: string) => ({ url: 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx', html });
  const mon = { date: '2026-11-23', fund: 'DEMO INDEX FUND', quantity: 100, price: 20, value: 2000 };
  const before: AdpStore = { version: 1, at: 'x', through: '2026-11-23', rows: [], balances: [{ date: '2026-10-31', fund: 'DEMO INDEX FUND', quantity: 99, price: 19, value: 1881 }], daily: [mon], closed: ['2026-11-26'] };
  const post = (price: string, amount: string) => async (from: string, to: string) => {
    if (to > '2026-11-27') return { url: 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorP.aspx', html: 'The ending date must be prior to or equal to the last price date: 11/27/2026' };
    return ok(from === '2026-10-01' ? ending('10/31/2026', '99.000', '19.0000', '$1,881.00') : ending('11/27/2026', '101.000', price, amount));
  };
  const { store } = await readAdpHistory(before, '2026-11-30', post('21.0000', '$2,121.00'), () => 'now');
  expect(store.daily).toEqual([mon, { date: '2026-11-27', fund: 'DEMO INDEX FUND', quantity: 101, price: 21, value: 2121 }]);
  expect(store.closed).toEqual(['2026-11-26']);
  expect(store.balances!.map((b) => b.date)).toEqual(['2026-10-31', '2026-11-27']);
  // the same day read again replaces its row, the other days stay
  const again = await readAdpHistory(store, '2026-11-30', post('21.5000', '$2,171.50'), () => 'now');
  expect(again.store.daily!.map((b) => `${b.date} ${b.value}`)).toEqual(['2026-11-23 2000', '2026-11-27 2171.5']);
  // a read that ends on a weekend day adds no daily row
  const sunday = await readAdpHistory(null, '2026-11-29', async (from, to) => ok(from >= '2026-11-01' ? ending(`${to.slice(5, 7)}/${to.slice(8, 10)}/2026`, '101.000', '21.0000', '$2,121.00') : NO_TABLE), () => 'now');
  expect(sunday.store.through).toBe('2026-11-29');
  expect(sunday.store.daily).toEqual([]);
  expect(sunday.store.closed).toEqual([]);
  // an unpriced day is no row (parseWindow leaves it out), so nothing is added either
  const unpriced = await readAdpHistory(before, '2026-11-30', post('0.000000', '$0.00'), () => 'now');
  expect(unpriced.store.daily).toEqual([mon]);
});

test('a day comes again whole: mergeDays replaces every fund of that day and keeps the order by day and fund', () => {
  const b = (date: string, fund: string, value: number) => ({ date, fund, quantity: 1, price: value, value });
  const kept = [b('2026-11-23', 'B FUND', 1), b('2026-11-24', 'A FUND', 2), b('2026-11-24', 'B FUND', 3)];
  expect(mergeDays(kept, [b('2026-11-24', 'A FUND', 5), b('2026-11-20', 'Z FUND', 9)])).toEqual([b('2026-11-20', 'Z FUND', 9), b('2026-11-23', 'B FUND', 1), b('2026-11-24', 'A FUND', 5)]);
  expect(mergeDays(kept, [])).toEqual(kept);
});

test('the plan value takes the daily table where it has the day, the month ends only where it does not', () => {
  const r: AdpTxn = { date: '2026-09-02', payDate: '', fund: 'F', type: '', kind: 'contribution', source: 'roth', quantity: 1, price: 1, net: 100 };
  const bal = (date: string, fund: string, value: number) => ({ date, fund, quantity: 1, price: value, value });
  const store: AdpStore = {
    version: 1, at: 'x', through: '2026-11-27', rows: [r],
    balances: [bal('2026-09-30', 'A FUND', 100), bal('2026-10-30', 'A FUND', 210), bal('2026-11-27', 'A FUND', 300), bal('2026-11-27', 'B FUND', 20)],
    daily: [bal('2026-10-29', 'A FUND', 200), bal('2026-10-29', 'B FUND', 5), bal('2026-10-30', 'A FUND', 205), bal('2026-10-30', 'B FUND', 6), bal('2026-11-27', 'A FUND', 300), bal('2026-11-27', 'B FUND', 20)],
  };
  // 10-30 and 11-27 come from the daily table alone (no double sum with the month end), 09-30 from the month end
  expect(adpSeries(store)).toEqual([{ date: '2026-09-01', value: 0 }, { date: '2026-09-30', value: 100 }, { date: '2026-10-29', value: 205 }, { date: '2026-10-30', value: 211 }, { date: '2026-11-27', value: 320 }]);
  expect(adpSeries({ ...store, daily: [] }).map((p) => p.date)).toEqual(['2026-09-01', '2026-09-30', '2026-10-30', '2026-11-27']);
});

test('the daily table read back from the sheet and the cached store keep the daily rows and the closed days', () => {
  const r: AdpTxn = { date: '2026-11-20', payDate: '', fund: 'DEMO INDEX FUND', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 };
  const day = { date: '2026-11-24', fund: 'DEMO INDEX FUND', quantity: 100, price: 20, value: 2000 };
  // a weekend row and a day with units but no price are left out; a missing cell reads as 0
  const fromSheet = adpStoreFromRows([r], 'at', [], [day, { ...day, date: '2026-11-28' }, { ...day, date: '2026-11-25', price: 0, value: 0 }, { date: '2026-11-23', fund: 'DEMO INDEX FUND', value: 0 }])!;
  expect(fromSheet.daily).toEqual([{ date: '2026-11-23', fund: 'DEMO INDEX FUND', quantity: 0, price: 0, value: 0 }, day]);
  expect(fromSheet.through).toBe('2026-11-24');
  expect(adpStoreFromRows([r], 'at')!.daily).toEqual([]);
  const cached = parseAdpStore(JSON.stringify({ version: 1, at: 'x', through: '2026-11-24', rows: [r], daily: [day, { ...day, date: '2026-11-25', price: 0 }], closed: ['2026-11-26', 'x', 7] }))!;
  expect(cached.daily).toEqual([day]);
  expect(cached.closed).toEqual(['2026-11-26']);
  // a store kept before 0.1.111 has neither
  const old = parseAdpStore(JSON.stringify({ version: 1, at: 'x', through: '2026-11-24', rows: [r] }))!;
  expect(old.daily).toBeUndefined();
  expect(old.closed).toBeUndefined();
});

test('a header with no row under it, not even the balances, is a changed table, not a quiet month', async () => {
  const stored: AdpStore = { version: 1, at: 'x', through: '2026-11-20', rows: [{ date: '2026-10-09', payDate: '', fund: 'F', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 }] };
  const ok = 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx';
  // a 13th cell in every row: no row has 12 cells any more
  const wide = OCT.replace(/<td><\/td><\/tr>/g, '<td></td><td></td></tr>');
  await expect(readAdpHistory(stored, '2026-11-30', async () => ({ url: ok, html: wide }))).rejects.toThrow('changed its history table');
  expect(stored.rows.length).toBe(1);
  const quiet = await readAdpHistory(stored, '2026-11-30', async () => ({ url: ok, html: QUIET }));
  expect(quiet.store.through).toBe('2026-11-30');
});
