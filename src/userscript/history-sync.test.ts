/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { pagePost, pagePostText, readHistory } from './history-sync';
import { CLOSED_LOTS_URL, CLOSED_POSITIONS_URL } from '../shared/realized';
import { TAX_SUMMARY_URL } from '../shared/tax-summary';

test('3Y for an account without points, 1M for one with points, a failure skips that account only', async () => {
  const asked: Array<{ url: string; body: { range: string; acctList: Array<{ acctNum: string; acctType: string }> } }> = [];
  const answer = (date: string, value: number) => ({ balHistoryDetail: { balances: [{ date, value }] } });
  const post = async (url: string, body: unknown) => {
    const b = body as { range: string; acctList: Array<{ acctNum: string; acctType: string }> };
    asked.push({ url, body: b });
    if (b.acctList[0]!.acctNum === 'X3') throw new Error('500');
    return answer('11/20/2026', b.acctList[0]!.acctNum === 'X1' ? 100 : 200);
  };
  const h = await readHistory([
    { number: 'X1', name: 'A', group: 'G', asOf: 't' },
    { number: 'X2', name: 'B', group: 'G', type: 'ROTH IRA', asOf: 't' },
    { number: 'X3', name: 'C', group: 'G', asOf: 't' },
  ], { X2: [{ date: '2026-11-19', value: 1 }] }, post, '2026-11-25');
  expect(asked.map((a) => [a.body.acctList[0]!.acctNum, a.body.range, a.body.acctList[0]!.acctType])).toEqual([['X1', '3Y', 'Brokerage'], ['X2', '1M', 'ROTH IRA'], ['X3', '3Y', 'Brokerage']]);
  expect(asked.every((a) => a.url === '/ftgw/digital/portfolio/api/BalanceHistory')).toBe(true);
  expect(h).toEqual({ X1: [{ date: '2026-11-20', value: 100 }], X2: [{ date: '2026-11-20', value: 200 }] });
});

test('the page POST refuses any other URL', async () => {
  await expect(pagePost('/ftgw/digital/trade/api/order', {})).rejects.toThrow('not allowed');
});

test('the tax info summary is one of the allowed reads: a same-origin POST of its body, no extra headers', async () => {
  const { TAX_SUMMARY_URL, taxSummaryRequest } = await import('../shared/tax-summary');
  const real = globalThis.fetch;
  const asked: Array<{ url: string; init: RequestInit }> = [];
  const fake = async (url: string, init: RequestInit) => { asked.push({ url, init }); return new Response('{"data":{}}', { status: 200 }); };
  globalThis.fetch = fake as unknown as typeof fetch;
  try {
    expect(await pagePost(TAX_SUMMARY_URL, taxSummaryRequest([{ number: 'X1' }], 2026))).toEqual({ data: {} });
  } finally {
    globalThis.fetch = real;
  }
  expect(asked.length).toBe(1);
  expect(asked[0]!.url).toBe(TAX_SUMMARY_URL);
  expect(asked[0]!.init.method).toBe('POST');
  expect(asked[0]!.init.credentials).toBe('include');
  expect(asked[0]!.init.headers).toEqual({ 'content-type': 'application/json', accept: 'application/json' });
  expect(JSON.parse(String(asked[0]!.init.body))).toEqual({ returnGainLoss: true, acctDetails: [{ acctNum: 'X1' }], taxYear: 2026 });
});

// a fake fetch for the closed positions reads: records each call, answers the given body and status
async function withFetch(answer: string, status: number, run: (asked: Array<{ url: string; init: RequestInit }>) => Promise<void>): Promise<void> {
  const real = globalThis.fetch;
  const asked: Array<{ url: string; init: RequestInit }> = [];
  const fake = async (url: string, init: RequestInit) => { asked.push({ url, init }); return new Response(answer, { status }); };
  globalThis.fetch = fake as unknown as typeof fetch;
  try {
    await run(asked);
  } finally {
    globalThis.fetch = real;
  }
}

test('the closed positions and lots are allowed reads: JSON and HTML, same origin, with the session', async () => {
  await withFetch('{"a":1}', 200, async (asked) => {
    expect(await pagePost(CLOSED_POSITIONS_URL, { a: 1 })).toEqual({ a: 1 });
    expect(asked.length).toBe(1);
    expect(asked[0]!.url).toBe(CLOSED_POSITIONS_URL);
    expect([asked[0]!.init.method, asked[0]!.init.credentials, asked[0]!.init.body]).toEqual(['POST', 'include', '{"a":1}']);
    expect(asked[0]!.init.headers).toEqual({ 'content-type': 'application/json', accept: 'application/json' });
  });
  await withFetch('<table></table>', 200, async (asked) => {
    expect(await pagePostText(CLOSED_LOTS_URL, { a: 1 })).toBe('<table></table>');
    expect(asked.length).toBe(1);
    expect([asked[0]!.url, asked[0]!.init.method, asked[0]!.init.credentials, asked[0]!.init.body]).toEqual([CLOSED_LOTS_URL, 'POST', 'include', '{"a":1}']);
    expect(asked[0]!.init.headers).toEqual({ 'content-type': 'application/json', accept: 'text/html' });
  });
});

test('no other URL, not even the page\'s own state save or an order, and no fetch for a refused one', async () => {
  await withFetch('{}', 200, async (asked) => {
    const save = '/ftgw/digital/positions/poswebex/api/state/save';
    await expect(pagePostText(save, {})).rejects.toThrow(`not allowed: ${save}`);
    await expect(pagePost(save, {})).rejects.toThrow(`not allowed: ${save}`);
    await expect(pagePostText('/ftgw/digital/trade/api/order', {})).rejects.toThrow('not allowed');
    expect(asked.length).toBe(0);
  });
});

test('the request token: added only to the two closed reads, never empty, never another header', async () => {
  await withFetch('{}', 200, async (asked) => {
    await pagePost(CLOSED_POSITIONS_URL, { a: 1 }, { 'x-csrf-token': 'csrf-demo' });
    await pagePostText(CLOSED_LOTS_URL, { a: 1 }, { 'x-csrf-token': 'csrf-demo' });
    expect(asked.map((a) => a.init.headers)).toEqual([
      { 'content-type': 'application/json', accept: 'application/json', 'x-csrf-token': 'csrf-demo' },
      { 'content-type': 'application/json', accept: 'text/html', 'x-csrf-token': 'csrf-demo' },
    ]);
  });
  await withFetch('{}', 200, async (asked) => {
    await expect(pagePost(CLOSED_POSITIONS_URL, {}, { authorization: 'x' })).rejects.toThrow('header not allowed: authorization');
    await expect(pagePost(CLOSED_POSITIONS_URL, {}, { 'x-csrf-token': '' })).rejects.toThrow('header not allowed: x-csrf-token');
    await expect(pagePost(TAX_SUMMARY_URL, {}, { 'x-csrf-token': 'csrf-demo' })).rejects.toThrow('header not allowed: x-csrf-token');
    expect(asked.length).toBe(0);
  });
});

test('a refused token is an error with the status only, never the token', async () => {
  await withFetch('', 403, async () => {
    const err = await pagePost(CLOSED_POSITIONS_URL, {}, { 'x-csrf-token': 'csrf-demo' }).catch((e: unknown) => e as Error);
    expect((err as Error).message).toBe('closedpositions 403');
    expect((err as Error).message).not.toContain('csrf-demo');
  });
});
