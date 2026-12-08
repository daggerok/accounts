/// <reference types="bun" />
// The read of the past 401k days, one day a query (readAdpDays): made-up funds, units and prices in the page's shape
import { expect, test } from 'bun:test';
import { DAYS_PART, DAY_PAUSE_MS, DAY_TRIES, ADP_FILL_GAP_MS, NoPriceDay, SessionEnded, dayAnswer, daysProgress, missingDays, movingFunds, neighbour, parseAdpStore, readAdpDays, readAdpHistory, seedDays, weekdays, type AdpBalance, type AdpStore, type AdpTxn, type DaysOptions } from './mykplan';
import { dayPage, page, row, usDate } from '../fixtures/mykplan-pages';

const OK = 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx';
const ERR = 'https://mykplan.adp.com/ParticipantSecure_Net/ErrorP.aspx';
const FUND = 'DEMO INDEX FUND';
// a price of its own for every day, so two trading days never look alike
const priceOf = (day: string): number => 20 + Number(day.slice(5, 7)) + Number(day.slice(8, 10)) / 100;
const bal = (date: string, price = priceOf(date), fund = FUND): AdpBalance => ({ date, fund, quantity: 100, price, value: Math.round(100 * price * 100) / 100 });
const money = (date: string): AdpTxn => ({ date, payDate: date, fund: FUND, type: 'Contribution - Employee Roth 401k', kind: 'contribution', source: 'roth', quantity: 2.5, price: 20, net: 50 });
const answer = (html: string, url = OK) => ({ url, html });
const priced = (day: string, price = priceOf(day)) => answer(dayPage(day, [[FUND, 100, price]]));
const signin = { url: 'https://online.adp.com/signin/v1/', html: '' };

// money first came on Monday 2026-10-05; the hourly read stored Friday 2026-11-27, the last price day: 40 weekdays
const base: AdpStore = { version: 1, at: 'x', through: '2026-11-27', rows: [money('2026-10-05')], balances: [], daily: [bal('2026-11-27')], closed: [], fill: { seeded: true } };

/**
 * The site: every day priced at its own price, except Thanksgiving 2026-11-26 answered with the prices of the day before
 * (a holiday with carried prices) and 2026-10-12 answered with the units and no price. `over`: other answers per day
 */
function site(over: Record<string, () => { url: string; html: string }> = {}) {
  const asked: string[] = [];
  const post = async (from: string, to: string) => {
    asked.push(from === to ? from : `${from}..${to}`);
    const f = over[from];
    if (f) return f();
    if (from === '2026-11-26') return priced(from, priceOf('2026-11-25'));
    if (from === '2026-10-12') return answer(page([row(FUND, usDate(from), '', 'Beginning Balance', '100.000', '0.000000', '$0.00'), row('', usDate(from), '', 'Ending Balance', '100.000', '0.000000', '$0.00')]));
    return priced(from);
  };
  return { asked, post };
}
function clock() {
  let t = Date.parse('2026-12-07T15:00:00Z');
  const sleeps: number[] = [];
  const saves: AdpStore[] = [];
  const notices: string[] = [];
  const opts: DaysOptions = { now: () => t, sleep: async (ms) => { sleeps.push(ms); }, save: (s) => { saves.push(s); }, notice: (kind, n, since) => { notices.push(`${kind} ${n} ${since}`); } };
  return { opts, sleeps, saves, notices, later: (ms = ADP_FILL_GAP_MS) => { t += ms; } };
}

test('the candidate days: weekdays from the first money day to the last price day, the missing ones newest first', () => {
  expect(weekdays('2026-11-20', '2026-11-24')).toEqual(['2026-11-20', '2026-11-23', '2026-11-24']);
  expect(weekdays('2026-11-21', '2026-11-22')).toEqual([]);
  expect(weekdays('x', '2026-11-22')).toEqual([]);
  const missing = missingDays(base);
  expect(missing.length).toBe(39);
  expect(missing.slice(0, 3)).toEqual(['2026-11-26', '2026-11-25', '2026-11-24']);
  expect(missing[missing.length - 1]).toBe('2026-10-05');
  // stored and closed days are not asked; no money row (or no store) asks nothing
  expect(missingDays({ ...base, daily: [bal('2026-11-27'), bal('2026-11-25')], closed: ['2026-11-26'] })[0]).toBe('2026-11-24');
  expect(missingDays({ ...base, rows: [] })).toEqual([]);
  expect(missingDays(null)).toEqual([]);
  // a dividend is not money coming in: the days start at the first contribution or transfer in
  expect(missingDays({ ...base, rows: [{ ...money('2026-11-02'), kind: 'dividend', source: '' }, money('2026-11-25')] })).toEqual(['2026-11-26', '2026-11-25']);
  expect(daysProgress(base)).toEqual({ done: 1, total: 40, since: '2026-10-05', days: 1 });
});

test('one day answer: priced, no price, carried, the date rules, the session, the nightly update and the failures', () => {
  const day = '2026-11-24';
  const ends = [{ fund: FUND, quantity: 100, price: priceOf(day), value: 100 * priceOf(day) }];
  expect(dayAnswer(day, priced(day))).toEqual({ kind: 'priced', ends: [{ fund: FUND, quantity: 100, price: 31.24, value: 3124 }] });
  // two funds, a contribution that day
  const two = dayPage(day, [[FUND, 100, 44.24], ['OTHER DEMO FUND', 10, 10.5]], [row('', usDate(day), usDate(day), 'Contribution - Employee Roth 401k', '1.000', '44.2400', '$44.24')]);
  expect(dayAnswer(day, answer(two))).toEqual({ kind: 'priced', ends: [{ fund: FUND, quantity: 100, price: 44.24, value: 4424 }, { fund: 'OTHER DEMO FUND', quantity: 10, price: 10.5, value: 105 }] });
  // the units and no price: mykplan has no price that day
  const unpriced = page([row(FUND, usDate(day), '', 'Beginning Balance', '100.000', '0.000000', '$0.00'), row('', usDate(day), '', 'Ending Balance', '100.000', '0.000000', '$0.00')]);
  expect(dayAnswer(day, answer(unpriced))).toEqual({ kind: 'closed', why: 'unpriced' });
  // one fund priced and one not: not a whole day, asked again
  const mixed = page([row(FUND, usDate(day), '', 'Ending Balance', '100.000', '44.240000', '$4,424.00'), row('OTHER DEMO FUND', usDate(day), '', 'Ending Balance', '10.000', '0.000000', '$0.00')]);
  expect(dayAnswer(day, answer(mixed)).kind).toBe('failed');
  // the table with no ending balance at all
  expect(dayAnswer(day, answer(page([])))).toEqual({ kind: 'closed', why: 'empty' });
  // the prices of the trading day before and no transaction: a holiday with carried prices; with a transaction it is a day
  expect(dayAnswer(day, priced(day), ends)).toEqual({ kind: 'closed', why: 'carried' });
  expect(dayAnswer(day, answer(dayPage(day, [[FUND, 100, priceOf(day)]], [row('', usDate(day), '', 'Dividends and Earnings', '0.100', '44.2400', '$4.42')])), ends).kind).toBe('priced');
  expect(dayAnswer(day, priced(day), [{ ...ends[0]!, price: 44.1 }]).kind).toBe('priced');
  // the date rule: a last price day on or after the day refuses the day itself; before it the day is not priced yet
  expect(dayAnswer(day, answer('<h2>The ending date must be prior to or equal to the last price date: 11/27/2026</h2>', ERR))).toEqual({ kind: 'closed', why: 'dateRule' });
  expect(dayAnswer(day, answer('<h2>The ending date must be prior to or equal to the last price date: 11/23/2026</h2>', ERR)).kind).toBe('failed');
  // before the plan's first day; an error that refuses the day as no business day
  expect(dayAnswer(day, answer('<p>The start date can be no earlier than 12/1/2026. To continue, ...</p>', ERR))).toEqual({ kind: 'closed', why: 'beforeStart' });
  expect(dayAnswer(day, answer('<p>The date entered is not a valid business day.</p>', ERR))).toEqual({ kind: 'closed', why: 'dateRule' });
  // the session: a sign-in page, ADP's SSO hold page, an error page about the session
  expect(dayAnswer(day, signin)).toEqual({ kind: 'session' });
  expect(dayAnswer(day, answer('<body>This page is used to hold your data while you are being authorized for your request.</body>'))).toEqual({ kind: 'session' });
  expect(dayAnswer(day, answer('<p>Your session has expired. Please log in again.</p>', ERR))).toEqual({ kind: 'session' });
  // the date rule with the date left empty (the nightly update): the read waits
  expect(dayAnswer(day, answer('<h2>The ending date must be prior to or equal to the last price date: . 12:00:00 AM.</h2>', ERR))).toEqual({ kind: 'noPrice' });
  // any other answer without the table
  expect(dayAnswer(day, answer('<p>An unexpected error has occurred.</p>', ERR))).toEqual({ kind: 'failed', why: '2026-11-24: An unexpected error has occurred.' });
  expect(dayAnswer(day, answer('<p>An error occurred while processing this request.</p>', 'https://mykplan.adp.com/participantsecure_net/GlobalError.aspx')).kind).toBe('failed');
  expect(dayAnswer(day, answer('<html><body>?</body></html>'))).toEqual({ kind: 'failed', why: '2026-11-24: answered without the history table' });
});

test('the neighbours of a day skip weekends and closed days; only a fund whose price moves can tell a carried holiday', () => {
  const s: AdpStore = { ...base, daily: [bal('2026-11-20'), bal('2026-11-24'), bal('2026-11-27')], closed: ['2026-11-23', '2026-11-26'] };
  expect(neighbour(s, '2026-11-24', -1).map((b) => b.date)).toEqual(['2026-11-20']);
  expect(neighbour(s, '2026-11-24', 1)).toEqual([]); // 11-25 is not stored
  expect(neighbour({ ...s, closed: ['2026-11-23', '2026-11-25', '2026-11-26'] }, '2026-11-24', 1).map((b) => b.date)).toEqual(['2026-11-27']);
  expect(neighbour({ ...s, daily: [] }, '2026-11-24', -1)).toEqual([]);
  expect(Array.from(movingFunds(s.daily!))).toEqual([FUND]);
  expect(movingFunds([bal('2026-11-20', 1, 'STABLE DEMO FUND'), bal('2026-11-23', 1, 'STABLE DEMO FUND')]).size).toBe(0);
});

test('the past is read in parts of 30 days, 3 s apart, newest first, at most one part per 10 minutes, until every day is answered', async () => {
  expect(ADP_FILL_GAP_MS).toBe(10 * 60 * 1000);
  const s = site();
  const c = clock();
  const first = await readAdpDays(base, s.post, c.opts);
  // one window [day, day] per day, newest first
  expect(s.asked.length).toBe(DAYS_PART);
  expect(s.asked.slice(0, 3)).toEqual(['2026-11-26', '2026-11-25', '2026-11-24']);
  expect(c.sleeps).toEqual(Array.from({ length: DAYS_PART - 1 }, () => DAY_PAUSE_MS));
  expect(c.notices).toEqual(['start 39 2026-10-05']);
  expect(first).toMatchObject({ asked: 30, done: 31, total: 40, waited: false, stopped: '', gaveUp: [] });
  // Thanksgiving came with the prices of the day before: told when that day arrived, left out of the table
  expect(first.store.closed).toEqual(['2026-11-26']);
  expect(first.store.daily!.some((b) => b.date === '2026-11-26')).toBe(false);
  expect(first.store.daily!.find((b) => b.date === '2026-11-24')).toEqual(bal('2026-11-24'));
  // kept at the start, every 5 days and at the end
  expect(c.saves.length).toBe(1 + DAYS_PART / 5 + 1);
  expect(new Set(c.saves[1]!.daily!.map((b) => b.date)).size).toBe(5); // 11-27 + 11-26..11-23, before the holiday was told
  expect(first.store.fill).toMatchObject({ seeded: true, announced: true, at: '2026-12-07T15:00:00.000Z' });
  // asked again at once (a reload of the viewer): the part waits
  const again = await readAdpDays(first.store, s.post, c.opts);
  expect(again).toMatchObject({ waited: true, asked: 0, done: 31 });
  expect(s.asked.length).toBe(DAYS_PART);
  // 10 minutes later: the last 9 days, the day with no price closed, the read is complete
  c.later();
  const last = await readAdpDays(again.store, s.post, c.opts);
  expect(s.asked.length).toBe(39);
  expect(s.asked[s.asked.length - 1]).toBe('2026-10-05');
  expect(last.store.closed).toEqual(['2026-10-12', '2026-11-26']);
  expect(missingDays(last.store)).toEqual([]);
  expect(c.notices).toEqual(['start 39 2026-10-05', 'done 38 2026-10-05']);
  expect(last.store.fill!.announced).toBe(false);
  expect(daysProgress(last.store)).toEqual({ done: 40, total: 40, since: '2026-10-05', days: 38 });
  // up to date: nothing is asked, nothing is told
  c.later();
  const none = await readAdpDays(last.store, s.post, c.opts);
  expect(none.asked).toBe(0);
  expect(s.asked.length).toBe(39);
  expect(c.notices.length).toBe(2);
  // a new last price day: one or two days a run, no notice
  c.later();
  const next = await readAdpDays({ ...last.store, through: '2026-12-01', daily: last.store.daily!.concat(bal('2026-12-01')) }, s.post, c.opts);
  expect(s.asked.slice(39)).toEqual(['2026-11-30']);
  expect(next.asked).toBe(1);
  expect(c.notices.length).toBe(2);
});

test('a sign-out in the middle of a part keeps the days read so far; the next part goes on where it stopped', async () => {
  const c = clock();
  // the 7th day asked answers the sign-in page
  const s = site({ '2026-11-18': () => signin });
  await expect(readAdpDays(base, s.post, c.opts)).rejects.toBeInstanceOf(SessionEnded);
  const kept = c.saves[c.saves.length - 1]!;
  expect(s.asked.length).toBe(7);
  expect(Array.from(new Set(kept.daily!.map((b) => b.date)))).toEqual(['2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27']);
  expect(kept.closed).toEqual(['2026-11-26']);
  expect(missingDays(kept)[0]).toBe('2026-11-18');
  // the store in Tampermonkey storage as it was, back after the sign-in and the gap
  c.later();
  const back = site();
  await readAdpDays(parseAdpStore(JSON.stringify(kept))!, back.post, c.opts);
  expect(back.asked[0]).toBe('2026-11-18');
  // the first part's notice is not given twice
  expect(c.notices).toEqual(['start 39 2026-10-05']);
  // the nightly update of mykplan: the read waits, the day is not marked
  const n = clock();
  await expect(readAdpDays(base, site({ '2026-11-26': () => answer('<h2>The ending date must be prior to or equal to the last price date: . 12:00:00 AM.</h2>', ERR) }).post, n.opts)).rejects.toBeInstanceOf(NoPriceDay);
  const waited = n.saves[n.saves.length - 1]!;
  expect(waited.closed).toEqual([]);
  expect(waited.fill!.misses).toBeUndefined();
});

test('a day with no usable answer stops the part, is asked again on the next runs and is closed after 3 runs', async () => {
  const c = clock();
  const s = site({ '2026-11-26': () => answer('<html><body>?</body></html>') });
  let store = base;
  for (let run = 1; run <= DAY_TRIES; run++) {
    const r = await readAdpDays(store, s.post, c.opts);
    store = r.store;
    // asked twice in a run (the site fails now and then), the part stops there
    expect(s.asked).toEqual(Array.from({ length: run * 2 }, () => '2026-11-26'));
    expect(r.stopped).toBe('2026-11-26: answered without the history table');
    expect(r.gaveUp).toEqual(run === DAY_TRIES ? ['2026-11-26'] : []);
    expect(store.fill!.misses).toEqual(run === DAY_TRIES ? undefined : { '2026-11-26': run });
    c.later();
  }
  expect(store.closed).toEqual(['2026-11-26']);
  // the read goes on with the older days
  await readAdpDays(store, s.post, c.opts);
  expect(s.asked[DAY_TRIES * 2]).toBe('2026-11-25');
  // a day that answers on a later run forgets its misses
  const once = clock();
  let n = 0;
  const flaky = site({ '2026-11-26': () => (++n <= 2 ? answer('<html><body>?</body></html>') : priced('2026-11-26')) });
  const r1 = await readAdpDays(base, flaky.post, once.opts);
  expect(r1.store.fill!.misses).toEqual({ '2026-11-26': 1 });
  once.later();
  const r2 = await readAdpDays(r1.store, flaky.post, once.opts);
  expect(r2.store.fill!.misses).toBeUndefined();
  expect(r2.store.daily!.some((b) => b.date === '2026-11-26')).toBe(true);
});

test('a holiday after a stored day: its carried prices are told by dayAnswer; a fund of a constant price never is', async () => {
  // money since Wednesday 11-25, Wednesday and Friday stored, Thursday missing
  const store: AdpStore = { ...base, rows: [money('2026-11-25')], daily: [bal('2026-11-25'), bal('2026-11-27')] };
  const carried = await readAdpDays(store, site().post, clock().opts);
  expect(carried.store.closed).toEqual(['2026-11-26']);
  // with a transaction that day it is a day of its own
  const withTxn = await readAdpDays(store, site({ '2026-11-26': () => answer(dayPage('2026-11-26', [[FUND, 100, priceOf('2026-11-25')]], [row('', '11/26/2026', '', 'Dividends and Earnings', '0.100', '45.2500', '$4.53')])) }).post, clock().opts);
  expect(withTxn.store.closed).toEqual([]);
  expect(withTxn.store.daily!.map((b) => b.date)).toEqual(['2026-11-25', '2026-11-26', '2026-11-27']);
  // a plan held only in a fund of a constant price: equal days are trading days
  const stable = (date: string) => bal(date, 1, 'STABLE DEMO FUND');
  const flat = await readAdpDays({ ...store, daily: [stable('2026-11-25'), stable('2026-11-27')] }, site({ '2026-11-26': () => answer(dayPage('2026-11-26', [['STABLE DEMO FUND', 100, 1]])) }).post, clock().opts);
  expect(flat.store.closed).toEqual([]);
  expect(flat.store.daily!.map((b) => b.date)).toEqual(['2026-11-25', '2026-11-26', '2026-11-27']);
});

test('self-healing: a lost store reads the tab back first and asks mykplan only for what the tab lacks; both lost read it all again', async () => {
  const full = (await readAdpDays((await readAdpDays(base, site().post, clock().opts)).store, site().post, { ...clock().opts, now: () => Date.parse('2026-12-08T00:00:00Z') })).store;
  expect(missingDays(full)).toEqual([]);
  // the tab as written: the daily rows; three rows deleted there by hand
  const tab: Array<Partial<AdpBalance>> = full.daily!.filter((b) => !['2026-11-02', '2026-11-03', '2026-11-16'].includes(b.date));
  // the script's store lost: the hourly read reads the history again, its store knows only the last price day
  const lost: AdpStore = { version: 1, at: 'x', through: '2026-11-27', rows: full.rows, balances: [], daily: [bal('2026-11-27')], closed: [] };
  expect(missingDays(lost).length).toBe(39);
  const seeded = seedDays(lost, tab);
  expect(seeded.fill).toEqual({ seeded: true });
  // the three deleted days and the two closed ones (kept only in the lost store) are all that is asked
  expect(missingDays(seeded)).toEqual(['2026-11-26', '2026-11-16', '2026-11-03', '2026-11-02', '2026-10-12']);
  const c = clock();
  const s = site();
  const healed = await readAdpDays(seeded, s.post, c.opts);
  expect(s.asked).toEqual(['2026-11-26', '2026-11-16', '2026-11-03', '2026-11-02', '2026-10-12']);
  expect(c.notices).toEqual([]); // one part: no notice of its own
  expect(missingDays(healed.store)).toEqual([]);
  expect(healed.store.daily).toEqual(full.daily);
  // the store's own row wins over the tab's for a day both have; weekend and unpriced rows of the tab are left out
  const mine = bal('2026-11-27', 50);
  expect(seedDays({ ...lost, daily: [mine] }, [bal('2026-11-27'), bal('2026-11-28'), { ...bal('2026-11-25'), price: 0 }]).daily).toEqual([mine]);
  // both lost: nothing in the tab, every day is asked again in the same parts
  const both = seedDays(lost, []);
  expect(missingDays(both).length).toBe(39);
  const b = clock();
  await readAdpDays(both, site().post, b.opts);
  expect(b.notices).toEqual(['start 39 2026-10-05']);
});

test('the pacing marks are kept in the cached store and carried by the hourly read', async () => {
  const fill = { at: '2026-12-07T15:00:00.000Z', announced: true, seeded: true, misses: { '2026-11-26': 2 } };
  const cached = parseAdpStore(JSON.stringify({ ...base, fill: { ...fill, misses: { ...fill.misses, x: 1, '2026-11-25': 'a' }, at: 5 } }))!;
  expect(cached.fill).toEqual({ announced: true, seeded: true, misses: { '2026-11-26': 2 } });
  expect(parseAdpStore(JSON.stringify(base))!.fill).toEqual({ seeded: true });
  expect(parseAdpStore(JSON.stringify({ ...base, fill: undefined }))!.fill).toBeUndefined();
  const { store } = await readAdpHistory({ ...base, balances: [bal('2026-10-30')], fill }, '2026-11-27', async (from, to) => answer(dayPage(to, [[FUND, 100, priceOf(to)]])), () => 'now');
  expect(store.fill).toEqual(fill);
  // the last part said it started but the days came another way: the read is complete all the same
  const c = clock();
  const done = await readAdpDays({ ...base, daily: weekdays('2026-10-05', '2026-11-27').map((d) => bal(d)), fill: { seeded: true, announced: true } }, site().post, c.opts);
  expect(done.asked).toBe(0);
  expect(c.notices).toEqual(['done 40 2026-10-05']);
  expect(done.store.fill!.announced).toBe(false);
});
