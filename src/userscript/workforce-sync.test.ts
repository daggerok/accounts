/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { payListUrl, statementPdfUrl, taxStatementsUrl } from '../shared/adp/workforce';
import { LOGOFF_GAP_MS } from './adp-sync';
import { REDRAW_SEEN_GAP_MS, WORKFORCE_GAP_MS, adpTrouble, blankNext, failedNext, payPageDrawn, redrawNext, signinFailed, goToPayPage, isPayPage, isWorkforceLogout, openWorkforceNow, payPageReady, transient, waitFor, workerIdOf, workforceDue, workforceGet, workforcePdf } from './workforce-sync';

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
  await expect(workforceGet(fake(() => json({}, 503)).f, 0, [])(taxStatementsUrl(W))).rejects.toThrow('ADP Workforce tax statements 503');
});

const PDF = statementPdfUrl(`/payroll/v1/workers/${W}/pay-statements/S6/images/I6`)!;
const file = (body: string, type = 'application/pdf', status = 200) => new Response(body, { status, headers: { 'content-type': type } });

test('the PDF of a statement has its own getter: the bytes of a PDF, from that address only', async () => {
  const { calls, f } = fake(() => file('%PDF-1.4 demo'));
  expect(new TextDecoder().decode(await workforcePdf(f, 0)(PDF))).toBe('%PDF-1.4 demo');
  expect([calls[0]!.init?.credentials, calls[0]!.init?.method, new Headers(calls[0]!.init?.headers).get('accept')]).toEqual(['include', undefined, 'application/pdf']);
  await expect(workforcePdf(f, 0)(payListUrl(W))).rejects.toThrow('not allowed');
  await expect(workforceGet(f, 0)(PDF)).rejects.toThrow('not allowed');
  expect(calls.length).toBe(1);
});

test('no PDF: a sign-in page, 401 or 403 ends the session, another answer is an error with none of its text, a 503 is asked again', async () => {
  const of = (r: () => Response) => workforcePdf(fake(r).f, 0, [0])(PDF);
  await expect(of(() => file('<html>sign in</html>', 'text/html'))).rejects.toThrow('session ended');
  await expect(of(() => file('', 'application/pdf', 401))).rejects.toThrow('session ended');
  await expect(of(() => file('Demo Bank', 'application/pdf'))).rejects.toThrow('ADP Workforce pay statement PDF: the answer is no PDF');
  await expect(of(() => file('%PDF-1.4', 'text/plain'))).rejects.toThrow('the answer is no PDF');
  let n = 0;
  const flaky = fake(() => { n += 1; return n === 1 ? file('', 'text/plain', 503) : file('%PDF-1.4'); });
  expect((await workforcePdf(flaky.f, 0, [0])(PDF)).length).toBe(8);
});

// a slow connection (owner 2026-12-05: "Failed to fetch", "internet is slow", "and or retries")
test('a dropped connection, a 5xx or a 429 is asked again after the pauses; the third failure counts', async () => {
  let n = 0;
  const flaky = fake(() => { n += 1; if (n === 1) throw new TypeError('Failed to fetch'); if (n === 2) return json({}, 503); return json({ ok: 1 }); });
  expect(await workforceGet(flaky.f, 0, [0, 0])(taxStatementsUrl(W))).toEqual({ ok: 1 });
  expect(flaky.calls.length).toBe(3);
  const down = fake(() => { throw new TypeError('Failed to fetch'); });
  await expect(workforceGet(down.f, 0, [0, 0])(taxStatementsUrl(W))).rejects.toThrow('Failed to fetch');
  expect(down.calls.length).toBe(3);
  const busy = fake(() => json({}, 429));
  await expect(workforceGet(busy.f, 0, [0])(taxStatementsUrl(W))).rejects.toThrow('ADP Workforce tax statements 429');
  expect(busy.calls.length).toBe(2);
});

test('an ended session, a refused address and a 404 are never asked again', async () => {
  const out = fake(() => json({}, 403));
  await expect(workforceGet(out.f, 0, [0, 0])(taxStatementsUrl(W))).rejects.toThrow('session ended');
  expect(out.calls.length).toBe(1);
  const gone = fake(() => json({}, 404));
  await expect(workforceGet(gone.f, 0, [0, 0])(taxStatementsUrl(W))).rejects.toThrow('ADP Workforce tax statements 404');
  expect(gone.calls.length).toBe(1);
  expect(transient(new TypeError('Failed to fetch'))).toBe(true);
  expect(transient(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true);
  expect(transient(new Error('ADP Workforce tax statements 404'))).toBe(false);
});

test('a request past its time limit is stopped and asked again', async () => {
  let n = 0;
  const slow = fake(() => json({}));
  const f = (async (url: string, init?: RequestInit) => {
    n += 1;
    if (n === 1) return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    return slow.f(url, init);
  }) as unknown as typeof fetch;
  expect(await workforceGet(f, 0, [0], 20)(taxStatementsUrl(W))).toEqual({});
  expect(n).toBe(2);
});

test('the read waits for the page: worker id and the statements title, or the time limit', async () => {
  expect(payPageReady('ADP Workforce Now - Pay & Tax Statements')).toBe(true);
  expect(payPageReady('ADP Workforce Now')).toBe(false);
  let t = 0;
  const clock = () => t;
  let checks = 0;
  expect(await waitFor(() => { checks += 1; t += 1000; return checks === 3; }, 10_000, 0, clock)).toBe(true);
  expect(checks).toBe(3);
  t = 0;
  expect(await waitFor(() => { t += 1000; return false; }, 5000, 0, clock)).toBe(false);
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

test('the logged-out page of Workforce is told apart from its app pages (owner 2026-12-05)', () => {
  expect(isWorkforceLogout('/public/logout_en.htm')).toBe(true);
  expect(isWorkforceLogout('/public/logout_es.htm')).toBe(true);
  expect(isWorkforceLogout('/public/logout.html')).toBe(true);
  expect(isWorkforceLogout('/theme/index.html')).toBe(false); // the app, Pay & Tax Statements lives in its hash
  expect(isWorkforceLogout('/')).toBe(false);
  expect(isWorkforceLogout('/public/login_en.htm')).toBe(false);
});

test('the "Sign In Failed" box of the Workforce app is told apart from a normal page (owner 2026-12-05)', () => {
  expect(signinFailed('Sign In Failed\nWe could not retrieve your information. Please try again later.\nReturn to Sign In Page')).toBe(true);
  expect(signinFailed('  sign in  failed   We could not\n retrieve your information.')).toBe(true);
  expect(signinFailed('ADP Workforce Now - Pay & Tax Statements\nPay Date  Net Pay  Gross Pay\nW-2')).toBe(false);
  expect(signinFailed('Sign In Failed')).toBe(false); // one sentence alone is not that box
  expect(signinFailed('We could not retrieve your information.')).toBe(false);
  expect(signinFailed('')).toBe(false);
});

test('that page goes to the start page at once, once in 10 minutes, never while ADP is down', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  expect(failedNext({ lastAt: null, now, downUntil: null })).toEqual({ next: 'go' });
  expect(failedNext({ lastAt: now - 60_000, now, downUntil: null })).toEqual({ next: 'wait', at: now - 60_000 + LOGOFF_GAP_MS, why: 'gap' });
  expect(failedNext({ lastAt: now - LOGOFF_GAP_MS, now, downUntil: null })).toEqual({ next: 'go' });
  expect(failedNext({ lastAt: null, now, downUntil: now + 3600_000 })).toEqual({ next: 'wait', at: now + 3600_000, why: 'down' });
  expect(failedNext({ lastAt: null, now, downUntil: now - 1 })).toEqual({ next: 'go' });
});

test('ADP\'s own error boxes on Pay & Tax Statements are told apart from a normal page (owner 2026-12-05)', () => {
  expect(adpTrouble('My Pay\nSomething went wrong. We\'re aware of the issue. Wait a few minutes and try again.\nRate: Frequency:')).toBe(true);
  expect(adpTrouble('Tax Statements\nWe apologize. There is a problem. Please try again later.')).toBe(true);
  expect(adpTrouble('Pay & Tax Statements\nMy Pay\nPay Date  Net Pay  Gross Pay\nTax Statements\nW-2')).toBe(false);
  expect(adpTrouble('Something went wrong')).toBe(false); // the My Pay box says both sentences
  expect(adpTrouble('')).toBe(false);
});

test('a blank Pay & Tax Statements page loads again at once, then at most once in 10 minutes, never during a maintenance', () => {
  const now = 1_000_000_000;
  expect(blankNext({ id: 'W1', failed: false, lastAt: null, now, downUntil: null })).toBe('read');
  expect(blankNext({ id: '', failed: true, lastAt: null, now, downUntil: null })).toBe('read');
  expect(blankNext({ id: '', failed: false, lastAt: null, now, downUntil: null })).toBe('reload');
  expect(blankNext({ id: '', failed: false, lastAt: now - 60_000, now, downUntil: null })).toBe('give-up');
  expect(blankNext({ id: '', failed: false, lastAt: now - LOGOFF_GAP_MS - 1, now, downUntil: null })).toBe('reload');
  expect(blankNext({ id: '', failed: false, lastAt: null, now, downUntil: now + 60_000 })).toBe('give-up');
});

test('a page that read fine is drawn once My Pay or ADP\'s own error box is on it, not by its title alone', () => {
  expect(payPageDrawn('Home Resources Myself\nPay & Tax Statements\nPrivacy Legal')).toBe(false);
  expect(payPageDrawn('Pay & Tax Statements\nMy Pay\nYear\nAll')).toBe(true);
  expect(payPageDrawn('Pay & Tax Statements\nSomething went wrong. We\'re aware of the issue. Wait a few minutes and try again.')).toBe(true);
});

test('an undrawn page loads again: after a read at once then once in 10 minutes, when looked at once a minute, never during a maintenance', () => {
  const now = 1_000_000_000;
  expect(redrawNext({ drawn: true, seen: true, lastAt: null, now, downUntil: null })).toBe('fine');
  expect(redrawNext({ drawn: false, seen: false, lastAt: null, now, downUntil: null })).toBe('reload');
  expect(redrawNext({ drawn: false, seen: false, lastAt: now - 60_000, now, downUntil: null })).toBe('wait');
  expect(redrawNext({ drawn: false, seen: false, lastAt: now - LOGOFF_GAP_MS - 1, now, downUntil: null })).toBe('reload');
  expect(redrawNext({ drawn: false, seen: true, lastAt: now - REDRAW_SEEN_GAP_MS - 1, now, downUntil: null })).toBe('reload');
  expect(redrawNext({ drawn: false, seen: true, lastAt: now - 10_000, now, downUntil: null })).toBe('wait');
  expect(redrawNext({ drawn: false, seen: true, lastAt: null, now, downUntil: now + 60_000 })).toBe('wait');
});
