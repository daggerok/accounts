/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { payListUrl, taxStatementsUrl } from '../shared/adp/workforce';
import { WORKFORCE_GAP_MS, goToPayPage, isPayPage, openWorkforceNow, workerIdOf, workforceDue, workforceGet } from './workforce-sync';

// made-up ids (public repo)
const W = 'WORKER0FAKE';
type Call = { url: string; init?: RequestInit };
const fake = (answer: (url: string) => Response) => {
  const calls: Call[] = [];
  const f = async (url: string, init?: RequestInit) => { calls.push({ url, init }); return answer(url); };
  return { calls, f: f as unknown as typeof fetch };
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json;charset=UTF-8' } });

test('a GET of an allowed address with the page credentials; anything else is refused before a request', async () => {
  const { calls, f } = fake(() => json({ payStatements: [] }));
  const get = workforceGet(f, 0);
  expect(await get(payListUrl(W))).toEqual({ payStatements: [] });
  expect(calls[0]!.init?.credentials).toBe('include');
  expect(calls[0]!.init?.method).toBeUndefined(); // GET
  expect(new Headers(calls[0]!.init?.headers).get('accept')).toBe('application/json');
  await expect(get(`https://my.adp.com/myadp_prefix/payroll/v1/workers/${W}/direct-deposits`)).rejects.toThrow('not allowed');
  await expect(get('https://workforcenow.adp.com/anything')).rejects.toThrow('not allowed');
  // the refusal never names the worker id
  await expect(get(`https://my.adp.com/myadp_prefix/payroll/v1/workers/${W}/x`)).rejects.not.toThrow(W);
  expect(calls.length).toBe(1);
});

test('401 or 403 or a page that is not JSON: the session ended; a 5xx keeps its status (the site\'s side)', async () => {
  await expect(workforceGet(fake(() => json({}, 401)).f, 0)(taxStatementsUrl(W))).rejects.toThrow('session ended');
  await expect(workforceGet(fake(() => json({}, 403)).f, 0)(taxStatementsUrl(W))).rejects.toThrow('session ended');
  await expect(workforceGet(fake(() => new Response('<html>sign in</html>', { headers: { 'content-type': 'text/html' } })).f, 0)(taxStatementsUrl(W))).rejects.toThrow('session ended');
  await expect(workforceGet(fake(() => json({}, 503)).f, 0)(taxStatementsUrl(W))).rejects.toThrow('ADP Workforce tax statements 503');
});

test('the worker id from the page window, or nothing', () => {
  expect(workerIdOf({ globalContextObject: { sessionContext: { user: { associateOId: W } } } })).toBe(W);
  expect(workerIdOf({ globalContextObject: { sessionContext: { user: { associateOId: 'a/b' } } } })).toBe('');
  expect(workerIdOf({})).toBe('');
  expect(workerIdOf(null)).toBe('');
});

test('the page, the hourly read, the third tab and the move to Pay & Tax Statements', () => {
  expect(isPayPage('#/Myself/PayandAnnualStatements')).toBe(true);
  expect(isPayPage('#/Myself/PayandAnnualStatements/Details')).toBe(true);
  expect(isPayPage('#/Myself/Home')).toBe(false);
  expect(isPayPage('')).toBe(false);
  const now = Date.parse('2026-11-28T12:00:00Z');
  expect(workforceDue(undefined, now)).toBe(true);
  expect(workforceDue(new Date(now - WORKFORCE_GAP_MS + 1000).toISOString(), now)).toBe(false);
  expect(workforceDue(new Date(now - WORKFORCE_GAP_MS).toISOString(), now)).toBe(true);
  // opened from the working signed-in mykplan tab, only when a read is wanted and no Workforce tab is there
  expect(openWorkforceNow({ lead: true, watching: false, asked: true, shouldOpen: true })).toBe(true);
  expect(openWorkforceNow({ lead: true, watching: true, asked: false, shouldOpen: true })).toBe(true);
  expect(openWorkforceNow({ lead: true, watching: false, asked: false, shouldOpen: true })).toBe(false);
  expect(openWorkforceNow({ lead: false, watching: true, asked: true, shouldOpen: true })).toBe(false);
  expect(openWorkforceNow({ lead: true, watching: true, asked: true, shouldOpen: false })).toBe(false);
  // a tab the script opened a moment ago that landed elsewhere moves; the owner's own tab stays
  expect(goToPayPage({ hash: '#/Myself/Home', openedAt: now - 10_000, now })).toBe(true);
  expect(goToPayPage({ hash: '#/Myself/PayandAnnualStatements', openedAt: now - 10_000, now })).toBe(false);
  expect(goToPayPage({ hash: '#/Myself/Home', openedAt: now - 10 * 60_000, now })).toBe(false);
  expect(goToPayPage({ hash: '#/Myself/Home', openedAt: 0, now })).toBe(false);
});
