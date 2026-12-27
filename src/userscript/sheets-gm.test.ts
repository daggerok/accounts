/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { fakeSheets, type FakeCall } from '../shared/sheets/fake-sheets';
import { TRANSACTIONS } from '../shared/sheets/tabs';
import type { Txn, TxnStore } from '../shared/transactions';
import { seedDays, type AdpStore } from '../shared/adp/mykplan';
import { ROWS, SIDEBAR } from '../shared/fixtures/grid';
import { buildDataset } from '../shared/parse';
import { setChunkChars, setRetrySleep } from '../shared/sheets/client';
import { GOOGLE_KEY, REJECTED_KEY, TokenRejected, gmFetch, handoffSheet, handoffWait, readAdpDaily, rejectedNow, setsAfterRead, storedHandoff, takesHandoff, tellsFailure, usableHandoff, writeKept, writeSets, type KeptPrints } from './sheets-gm';

test('gmFetch turns GM_xmlhttpRequest into a Response', async () => {
  const seen: Array<{ method: string; url: string; headers?: Record<string, string>; data?: string }> = [];
  const fetcher = gmFetch((d) => { seen.push(d); d.onload({ status: 200, responseText: '{"ok":1}', responseHeaders: 'content-type: application/json\r\nx-a: b' }); });
  const r = await fetcher('https://sheets.googleapis.com/v4/x', { method: 'PUT', headers: { Authorization: 'Bearer t' }, body: '{"a":1}' });
  expect(await r.json()).toEqual({ ok: 1 });
  expect(r.headers.get('x-a')).toBe('b');
  expect(seen[0]).toMatchObject({ method: 'PUT', url: 'https://sheets.googleapis.com/v4/x', data: '{"a":1}' });
  expect(seen[0]!.headers!.authorization).toBe('Bearer t');
  const failing = gmFetch((d) => d.onerror(new Error('x')));
  await expect(failing('https://x')).rejects.toThrow('network error');
});

test('a handed-over token is used only with more than a minute left', () => {
  const now = 1_000_000;
  const raw = (expiresAt: number) => JSON.stringify({ token: 't', expiresAt, spreadsheetId: 's' });
  expect(usableHandoff(raw(now + 120_000), now)?.token).toBe('t');
  expect(usableHandoff(raw(now + 30_000), now)).toBeNull();
  expect(usableHandoff('{bad', now)).toBeNull();
  expect(usableHandoff(JSON.stringify({ token: 't', expiresAt: now + 999_999 }), now)).toBeNull();
});

describe('a handed-over token that Sheets rejects (made-up tokens)', () => {
  const now = 1_000_000;
  const raw = (token: string, expiresAt: number, spreadsheetId = 'book') => JSON.stringify({ token, expiresAt, spreadsheetId });

  test('is not used again, and the panel says to click in the viewer instead of ☁️', () => {
    const kept = raw('t1', now + 900_000);
    expect(usableHandoff(kept, now, [now + 900_000])).toBeNull();
    expect(usableHandoff(kept, now, [now + 800_000])?.token).toBe('t1');
    expect(handoffWait(kept, now, [now + 900_000])).toEqual({ rejected: true, note: 'sheets: Google did not accept the sign-in: click anywhere in the viewer, it renews it' });
    expect(handoffWait(null, now, []).rejected).toBe(false);
    expect(handoffWait(raw('t1', now - 1), now, [now - 1]).rejected).toBe(false); // it ran out: the usual wait for ☁️
  });

  test('never replaces a good one handed over by another viewer tab', () => {
    const good = raw('t2', now + 900_000);
    const bad = raw('t1', now + 800_000);
    const marks = [now + 800_000];
    expect(takesHandoff(good, bad, now, marks)).toBe(false);
    expect(takesHandoff(bad, good, now, marks)).toBe(true);
    expect(takesHandoff(null, bad, now, marks)).toBe(true);
    // another spreadsheet and a disconnect always go through
    expect(takesHandoff(good, raw('t1', now + 800_000, 'other'), now, marks)).toBe(true);
    expect(takesHandoff(good, JSON.stringify({ token: '', expiresAt: 0, spreadsheetId: '' }), now, marks)).toBe(true);
  });

  test('one rejected token is told once; a quiet write keeps any other failure to the panel', () => {
    expect(tellsFailure(new TokenRejected(true, 5), true)).toBe(true);
    expect(tellsFailure(new TokenRejected(false, 5), false)).toBe(false);
    expect(tellsFailure(new Error('403'), false)).toBe(true);
    expect(tellsFailure(new Error('403'), true)).toBe(false);
  });

  // Tampermonkey's storage as globals, only for these tests
  const gm = globalThis as unknown as Record<string, unknown>;
  const withStorage = async (start: Record<string, unknown>, fn: (kept: Record<string, unknown>) => Promise<void>) => {
    const kept = { ...start };
    gm.GM_getValue = (k: string, d: unknown) => (k in kept ? kept[k] : d);
    gm.GM_setValue = (k: string, v: unknown) => { kept[k] = v; };
    try { await fn(kept); } finally { delete gm.GM_getValue; delete gm.GM_setValue; }
  };
  const refusing = (bad: string, f: ReturnType<typeof fakeSheets>): { fetch: typeof f.fetch; used: string[] } => {
    const used: string[] = [];
    return { used, fetch: async (url, init) => {
      const token = new Headers(init?.headers).get('authorization')!.slice(7);
      used.push(token);
      return token === bad ? new Response(JSON.stringify({ error: { message: 'Invalid Credentials' } }), { status: 401 }) : f.fetch(url, init);
    } };
  };

  test('a 401 marks the token by its expiry time only; the second write is not the first to see it', async () => {
    const g = { token: 'secret-t1', expiresAt: Date.now() + 1_800_000, spreadsheetId: 'book' };
    await withStorage({ [GOOGLE_KEY]: JSON.stringify(g) }, async (kept) => {
      const { fetch } = refusing('secret-t1', fakeSheets());
      const first = await readAdpDaily(g, fetch).catch((e: unknown) => e);
      expect(first).toBeInstanceOf(TokenRejected);
      expect(first).toMatchObject({ first: true, minutesLeft: 30 });
      expect(kept[REJECTED_KEY]).toBe(JSON.stringify([g.expiresAt]));
      expect(rejectedNow()).toEqual([g.expiresAt]);
      expect(storedHandoff()).toBeNull();
      expect(await readAdpDaily(g, fetch).catch((e: unknown) => e)).toMatchObject({ first: false });
    });
  });

  test('a token handed over while the write ran is taken and the write goes on', async () => {
    const g = { token: 't1', expiresAt: Date.now() + 1_800_000, spreadsheetId: 'book' };
    const next = { ...g, token: 't2', expiresAt: Date.now() + 3_600_000 };
    await withStorage({ [GOOGLE_KEY]: JSON.stringify(next) }, async () => {
      const { fetch, used } = refusing('t1', fakeSheets());
      expect(await readAdpDaily(g, fetch)).toEqual([]);
      expect(used[0]).toBe('t1');
      expect(used.slice(1).every((x) => x === 't2')).toBe(true);
      expect(rejectedNow()).toEqual([g.expiresAt]);
    });
    // another spreadsheet's sign-in is never taken for this write
    await withStorage({ [GOOGLE_KEY]: JSON.stringify({ ...next, spreadsheetId: 'other' }) }, async () => {
      await expect(readAdpDaily(g, refusing('t1', fakeSheets()).fetch)).rejects.toThrow('Google did not accept the sign-in');
    });
  });
});

test('the spreadsheet of a handoff is known even when its token expired', () => {
  expect(handoffSheet(JSON.stringify({ token: 't', expiresAt: 0, spreadsheetId: 's' }))).toBe('s');
  expect(handoffSheet(JSON.stringify({ token: '', expiresAt: 0, spreadsheetId: '' }))).toBe('');
  expect(handoffSheet('{bad')).toBe('');
  expect(handoffSheet(null)).toBe('');
});

describe('fidelity_transactions in parts, prints kept per spreadsheet (writeKept)', () => {
  // parts of 9,000 characters: 180 rows go in 3 parts like 18,000 rows in parts of 900,000 (CHUNK_CHARS). The real
  // size made each test move megabytes, about 0.6 s alone and past the 5 s test timeout on a loaded machine
  beforeAll(() => { setRetrySleep(async () => {}); setChunkChars(9_000); });
  afterAll(() => { setRetrySleep(); setChunkChars(); });
  // made-up rows only, sorted by date like the store; about 60 rows per part
  const row = (i: number, tag = ''): Txn => ({ account: `X${i % 7}`, date: `2026-${String(1 + Math.floor(i / 26)).padStart(2, '0')}-${String(1 + (i % 26)).padStart(2, '0')}`, mnemonic: 'DIV', cat: 'DV', sub: 'VP', dir: 'D', symbol: `SYM${i % 300}`, qty: i % 13, net: i / 100, desc: `MADE UP ROW ${i}${tag} DIVIDEND RECEIVED MADE UP SECURITY NAME CLASS A`, cancelled: false });
  const rows = (n: number, from = 0): Txn[] => Array.from({ length: n }, (_, i) => row(from + i));
  const storeOf = (r: Txn[], at = '2026-11-24T17:00:00.000Z'): TxnStore => ({ version: 1, at, synced: { X0: '2026-11-24', X1: '2026-11-24' }, rows: r });
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  const memory = (start: KeptPrints | null = null) => { let k = start; return { get: () => k, set: (v: KeptPrints) => { k = JSON.parse(JSON.stringify(v)) as KeptPrints; } }; };
  const isTxnRows = (x: FakeCall) => x.method === 'PUT' && /fidelity_transactions!A\d/.test(decodeURIComponent(x.url)) && !/!A1:/.test(decodeURIComponent(x.url));
  // the tabs a reader sees, fidelity_updates without its write times (they differ between two runs)
  const content = (f: ReturnType<typeof fakeSheets>) => Object.fromEntries(Object.keys(f.tabs).sort().map((t) => [t, t === 'fidelity_updates' ? f.tabs[t]!.values.map((v) => v.slice(0, 1)) : f.tabs[t]!.values]));
  // the old way: every set written whole, prints only for whole sets
  const full = async (f: ReturnType<typeof fakeSheets>, store: TxnStore) => { await writeSets(['transactions'], { ds: null, store }, {}, g, f.fetch, () => {}); };

  test('5 rows appended to 180: only the last part goes out, the sheet equals a full rewrite', async () => {
    const a = fakeSheets();
    const b = fakeSheets();
    const kept = memory();
    const s1 = storeOf(rows(180));
    const s2 = storeOf(rows(185), '2026-11-24T17:10:00.000Z');
    await writeKept(['transactions'], { ds: null, store: s1 }, g, a.fetch, kept);
    await full(b, s1);
    expect(a.calls.filter(isTxnRows).length).toBeGreaterThan(2);
    expect(kept.get()!.chunks![TRANSACTIONS.name]!.length).toBe(a.calls.filter(isTxnRows).length);
    a.calls.length = 0;
    b.calls.length = 0;
    expect(await writeKept(['transactions'], { ds: null, store: s2 }, g, a.fetch, kept)).toEqual(['transactions']);
    await full(b, s2);
    expect(a.calls.filter(isTxnRows)).toHaveLength(1);
    expect(content(a)).toEqual(content(b));
  });

  test('a different spreadsheet, or no prints kept: every part is written', async () => {
    const a = fakeSheets();
    const kept = memory();
    await writeKept(['transactions'], { ds: null, store: storeOf(rows(180)) }, g, a.fetch, kept);
    const parts = kept.get()!.chunks![TRANSACTIONS.name]!.length;
    // the prints were for another spreadsheet (this one is new to them)
    const other = memory({ ...kept.get()!, id: 'another-book' });
    a.calls.length = 0;
    await writeKept(['transactions'], { ds: null, store: storeOf(rows(181)) }, g, a.fetch, other);
    expect(a.calls.filter(isTxnRows)).toHaveLength(parts);
    expect(other.get()!.id).toBe('book');
    // kept by a version before the chunk prints: the set print alone
    const old = memory({ id: 'book', prints: {} });
    a.calls.length = 0;
    await writeKept(['transactions'], { ds: null, store: storeOf(rows(182)) }, g, a.fetch, old);
    expect(a.calls.filter(isTxnRows)).toHaveLength(parts);
  });

  // a write that fails on its second part, then a retry: with `next` (the same rows again) and with the rows of the
  // first write (a row that came and went: the parts the failed write changed must not be trusted)
  for (const retry of ['the same rows', 'the rows before']) {
    test(`a failure mid-way, then a retry with ${retry}, ends with the right sheet`, async () => {
      const a = fakeSheets();
      const b = fakeSheets();
      const kept = memory();
      const before = rows(180);
      const s1 = storeOf(before);
      // a row in the first part: every part after it moves
      const s2 = storeOf(before.slice(0, 10).concat([{ ...row(10, ' late'), net: 999.99 }], before.slice(10)), '2026-11-24T17:10:00.000Z');
      await writeKept(['transactions'], { ds: null, store: s1 }, g, a.fetch, kept);
      await full(b, s1);
      let n = 0;
      // a part that fails on all 4 tries of the call (a single 503 is retried, client.test.ts)
      a.failures.push({ when: (x) => isTxnRows(x) && ++n === 2, status: 503 });
      for (let k = 0; k < 3; k++) a.failures.push({ when: (x) => isTxnRows(x) && n >= 2, status: 503 });
      await expect(writeKept(['transactions'], { ds: null, store: s2 }, g, a.fetch, kept)).rejects.toThrow('503');
      // nothing kept claims the half-written tab
      expect(kept.get()!.prints!.transactions).toBeUndefined();
      expect(kept.get()!.chunks![TRANSACTIONS.name]).toBeUndefined();
      const s3 = retry === 'the same rows' ? s2 : storeOf(before, '2026-11-24T17:20:00.000Z');
      await writeKept(['transactions'], { ds: null, store: s3 }, g, a.fetch, kept);
      await full(b, s3);
      expect(content(a)).toEqual(content(b));
      expect(kept.get()!.prints!.transactions).toBeDefined();
    });
  }

  test('a set skipped as unchanged keeps its parts; other sets do not touch them', async () => {
    const a = fakeSheets();
    const kept = memory();
    const s1 = storeOf(rows(100));
    await writeKept(['transactions'], { ds: null, store: s1 }, g, a.fetch, kept);
    const chunks = kept.get()!.chunks;
    a.calls.length = 0;
    expect(await writeKept(['transactions', 'summary'], { ds: null, store: s1 }, g, a.fetch, kept)).toEqual([]);
    // nothing is written: the one request is the list of tabs, which says the set's tabs are still there
    expect(a.calls.map((c) => c.method)).toEqual(['GET']);
    expect(kept.get()!.chunks).toEqual(chunks!);
  });

  test('a tab deleted in the spreadsheet is written again from the same data, whole', async () => {
    const a = fakeSheets();
    const kept = memory();
    const s1 = storeOf(rows(100));
    await writeKept(['transactions'], { ds: null, store: s1 }, g, a.fetch, kept);
    const before = content(a);
    delete a.tabs.fidelity_transactions;
    expect(await writeKept(['transactions'], { ds: null, store: s1 }, g, a.fetch, kept)).toEqual(['transactions']);
    expect(content(a)).toEqual(before);
    // and with every tab back, the same data is skipped again
    expect(await writeKept(['transactions'], { ds: null, store: s1 }, g, a.fetch, kept)).toEqual([]);
  });
});

test('a read that is a job offers every set to the sheet, a quiet read of the watch only what it read', () => {
  expect(setsAfterRead(true)).toEqual(['summary', 'positions', 'transactions', 'betas', 'ranges', 'performance', 'taxes', 'closes', 'realized', 'payouts']);
  expect(setsAfterRead(false)).toEqual(['summary', 'positions']);
});

test('the adp set writes the 401k daily balances to their own tab and writes it again when it is deleted', async () => {
  // made-up fund and amounts (public repo)
  const f = fakeSheets();
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  const day = (date: string, value: number) => ({ date, fund: 'DEMO INDEX FUND', quantity: 10, price: value / 10, value });
  const adp: AdpStore = { version: 1, at: 'x', through: '2026-11-24', rows: [{ date: '2026-11-20', payDate: '', fund: 'DEMO INDEX FUND', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 }], balances: [day('2026-10-30', 190)], daily: [day('2026-11-23', 200), day('2026-11-24', 210)], closed: [] };
  const first = await writeSets(['adp'], { ds: null, store: null, adp }, {}, g, f.fetch, () => {});
  expect(first.done).toEqual(['adp']);
  expect(f.tabs['adp_mykplan_balances_daily']!.values).toEqual([['date', 'fund_name', 'quantity', 'price', 'balance'], ['2026-11-23', 'DEMO INDEX FUND', 10, 20, 200], ['2026-11-24', 'DEMO INDEX FUND', 10, 21, 210]]);
  // nothing new and every tab there: skipped
  expect((await writeSets(['adp'], { ds: null, store: null, adp }, first.prints, g, f.fetch, () => {})).done).toEqual([]);
  // the daily tab deleted by hand: the same content is written again
  delete f.tabs['adp_mykplan_balances_daily'];
  expect((await writeSets(['adp'], { ds: null, store: null, adp }, first.prints, g, f.fetch, () => {})).done).toEqual(['adp']);
  expect(f.tabs['adp_mykplan_balances_daily']!.values.length).toBe(3);
});

test('a store that lost its daily rows reads them back from the tab, so its whole-tab write keeps every day', async () => {
  // made-up fund and amounts (public repo)
  const f = fakeSheets();
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  // no tab yet: nothing to read back
  expect(await readAdpDaily(g, f.fetch)).toEqual([]);
  const day = (date: string, value: number) => ({ date, fund: 'DEMO INDEX FUND', quantity: 10, price: value / 10, value });
  const rows: AdpStore['rows'] = [{ date: '2026-11-20', payDate: '', fund: 'DEMO INDEX FUND', type: 't', kind: 'contribution', source: 'roth', quantity: 1, price: 19, net: 19 }];
  const adp: AdpStore = { version: 1, at: 'x', through: '2026-11-24', rows, balances: [], daily: [day('2026-11-20', 190), day('2026-11-23', 200), day('2026-11-24', 210)], closed: [] };
  await writeSets(['adp'], { ds: null, store: null, adp }, {}, g, f.fetch, () => {});
  // the script's store lost: the hourly read knows only its last price day, the tab still has all three
  const lost: AdpStore = { ...adp, daily: [day('2026-11-24', 211)] };
  const back = seedDays(lost, await readAdpDaily(g, f.fetch));
  expect(back.daily).toEqual([day('2026-11-20', 190), day('2026-11-23', 200), day('2026-11-24', 211)]);
  await writeSets(['adp'], { ds: null, store: null, adp: back }, {}, g, f.fetch, () => {});
  expect(f.tabs['adp_mykplan_balances_daily']!.values.length).toBe(4);
});

describe('one set that cannot be written (A-5)', () => {
  // made-up rows and amounts (public repo)
  const g = { token: 't', expiresAt: Date.now() + 3600_000, spreadsheetId: 'book' };
  const data = { ds: buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-11-20T10:00:00.000Z' }), store: null, adp: { version: 1, at: 'x', through: '2026-11-24', rows: [{ date: '2026-11-20', payDate: '', fund: 'DEMO INDEX FUND', type: 't', kind: 'dividend', source: '', quantity: 0, price: 0, net: 1 }], balances: [], daily: [{ date: '2026-11-24', fund: 'DEMO INDEX FUND', quantity: 10, price: 21, value: 210 }], closed: [] } satisfies AdpStore };
  const sets = ['summary', 'positions', 'adp'] as const;
  const run = async (status: number, times: number) => {
    const f = fakeSheets();
    let kept: KeptPrints | null = null;
    const told: string[][] = [];
    const storage = { get: () => kept, set: (k: KeptPrints) => { kept = k; }, wrote: (s: string[]) => { told.push(s); } };
    for (let i = 0; i < times; i++) f.failures.push({ when: (c) => c.method === 'PUT' && decodeURIComponent(c.url).includes('fidelity_positions'), status });
    const err = await writeKept(sets, data, g, f.fetch, storage).catch((e: unknown) => e);
    const marks = () => (f.tabs.fidelity_updates?.values ?? []).map((v) => v[0]).filter((x) => sets.includes(x as 'adp'));
    return { f, err, told, marks, storage, prints: () => Object.keys(kept?.prints ?? {}) };
  };
  beforeAll(() => { setRetrySleep(async () => {}); });
  afterAll(() => { setRetrySleep(); });

  test('the others are written, marked, kept and told; its error is thrown and only it goes out again', async () => {
    const r = await run(403, 1);
    expect(String(r.err)).toContain('403');
    expect(r.marks()).toEqual(['summary', 'adp']);
    expect(r.prints()).toEqual(['summary', 'adp']);
    expect(r.told).toEqual([['summary', 'adp']]);
    expect(await writeKept(sets, data, g, r.f.fetch, r.storage)).toEqual(['positions']);
    expect(r.marks()).toEqual(['summary', 'positions', 'adp']);
  });

  test('Google not answering after every retry ends the run; what was written before is marked', async () => {
    const r = await run(503, 4);
    expect(String(r.err)).toContain('503');
    expect(r.marks()).toEqual(['summary']);
    expect(r.told).toEqual([['summary']]);
    expect(r.f.tabs.adp_mykplan_balances_daily).toBeUndefined();
  });
});
