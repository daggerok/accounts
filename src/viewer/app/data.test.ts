/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, test } from 'bun:test';

beforeAll(() => GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' }));
// the stores are shared by every test file of the run: leave them empty, else the next file that draws the whole App
// sees this file's copy (a slow runner timed out the guide and nav-tree tests that way, 2026-12-18). The popup of the last
// test too: a popup left in `notices` takes the first Esc of the next App (ui/Notices.tsx), so the guide test's Esc did
// not close its window on CI
afterAll(async () => {
  const { dataset, transactions, notices, notifyOn, sheetPin } = await import('./data');
  dataset.set({ ds: null, source: null, error: null });
  transactions.set(null);
  notices.set([]);
  notifyOn.set(false);
  sheetPin.set(null);
  GlobalRegistrator.unregister();
});

const ds = (builtAt: string, history?: Record<string, Array<{ date: string; value: number }>>) => JSON.stringify({ version: 1, builtAt, asOf: null, accounts: [], positions: [], warnings: [], history });

test('a copy without the daily history (the sheet, same time) keeps the history already shown', async () => {
  const { accept, dataset } = await import('./data');
  expect(accept(ds('2026-11-24T04:38:30Z', { A: [{ date: '2026-11-20', value: 1 }] }), 'sheets')).toBe(true);
  expect(accept(ds('2026-11-24T04:38:30Z'), 'sheets')).toBe(true);
  expect(dataset.get().ds!.history).toEqual({ A: [{ date: '2026-11-20', value: 1 }] });
  // a newer copy with a new day adds it
  accept(ds('2026-11-25T04:00:00Z', { A: [{ date: '2026-11-21', value: 2 }] }), 'sheets');
  expect(dataset.get().ds!.history!.A!.map((p) => p.date)).toEqual(['2026-11-20', '2026-11-21']);
  // an older copy is still refused
  expect(accept(ds('2026-11-01T00:00:00Z'), 'cache')).toBe(false);
});

test('a dataset already checked (the sheet) is taken as it is, with the same rules as JSON', async () => {
  const { accept, dataset } = await import('./data');
  const { parseDataset } = await import('../../shared/model');
  const before = dataset.get().ds!;
  const next = parseDataset(ds('2026-11-26T04:00:00Z'))!;
  expect(accept(next, 'sheets')).toBe(true);
  // the history already shown stays, an older object is refused like older JSON
  expect(dataset.get().ds!.history).toEqual(before.history);
  expect(dataset.get().ds!.builtAt).toBe('2026-11-26T04:00:00Z');
  expect(accept(parseDataset(ds('2026-11-02T00:00:00Z'))!, 'sheets')).toBe(false);
});

test('a transactions store built from the sheet is taken as it is; a newer one shown is kept', async () => {
  const { acceptTxns, transactions } = await import('./data');
  const store = { version: 1 as const, at: '2026-11-25T10:00:00Z', synced: { A: '2026-11-25' }, rows: [] };
  acceptTxns(store);
  expect(transactions.get()).toBe(store);
  acceptTxns(JSON.stringify({ ...store, at: '2026-11-24T10:00:00Z' }));
  expect(transactions.get()).toBe(store);
  acceptTxns({ version: 2 } as never);
  expect(transactions.get()).toBe(store);
});

test('bridge status: a spreadsheet waiting for Allow on Fidelity, and a notice shows as a popup while 🔔 is on', async () => {
  const { startData, sheetPin, notifyOn, notices } = await import('./data');
  const { makeNotice } = await import('../../shared/notice');
  startData();
  const send = (type: string, json: string) => window.dispatchEvent(new MessageEvent('message', { data: { type, json }, origin: location.origin }));
  send('accounts:sheet-pin', JSON.stringify({ waiting: 'ask', tail: '…bbbbbb' }));
  expect(sheetPin.get()).toEqual({ waiting: 'ask', tail: '…bbbbbb' });
  send('accounts:sheet-pin', JSON.stringify({ waiting: 'declined', tail: '…bbbbbb' }));
  expect(sheetPin.get()?.waiting).toBe('declined');
  send('accounts:sheet-pin', JSON.stringify({ waiting: null }));
  expect(sheetPin.get()).toBeNull();
  // the whole id never shows, even if a longer value came
  send('accounts:sheet-pin', JSON.stringify({ waiting: 'ask', tail: 'made-up-whole-id-123456' }));
  expect(sheetPin.get()?.tail).toBe('-123456');
  // another origin is ignored
  window.dispatchEvent(new MessageEvent('message', { data: { type: 'accounts:sheet-pin', json: JSON.stringify({ waiting: null }) }, origin: 'https://example.com' }));
  expect(sheetPin.get()).not.toBeNull();
  // the viewer is where the notice shows (never a browser notification): with 🔔 on it pops up
  notices.set([]);
  send('accounts:notify', JSON.stringify({ on: true }));
  expect(notifyOn.get()).toBe(true);
  send('accounts:notice', makeNotice('ok', 'read: 2 accounts', Date.now()));
  expect(notices.get().map((n) => n.text)).toEqual(['read: 2 accounts']);
});
