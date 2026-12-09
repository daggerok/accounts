/// <reference types="bun" />
/// <reference lib="esnext" />
// The setup steps are a pure function of what the screen has (review RE7), and the saved config is a store that
// changes with `setConfig`, so a draw never reads localStorage
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' }));
afterAll(() => GlobalRegistrator.unregister());

test('setupState: each step comes from its own input, the optional login too', async () => {
  const { setupState, setupDone, setupStarted } = await import('./GetStarted');
  const none = setupState(null, { clientId: '', spreadsheetId: '' }, { connected: false }, { ds: null }, null);
  expect(none).toEqual({ clientId: false, connected: false, spreadsheet: false, script: false, login: false, data: false });
  expect(setupStarted(none)).toBe(false);
  expect(setupDone(none)).toBe(false);
  const all = setupState('0.1.1', { clientId: 'c', spreadsheetId: 's' }, { connected: true }, { ds: {} }, true);
  expect(all).toEqual({ clientId: true, connected: true, spreadsheet: true, script: true, login: true, data: true });
  expect(setupDone(all)).toBe(true);
  // a Client ID alone is "started" but not done; a saved login false and unknown (null) both read as no login
  const some = setupState(null, { clientId: 'c', spreadsheetId: '' }, { connected: false }, { ds: null }, false);
  expect(setupStarted(some)).toBe(true);
  expect(setupDone(some)).toBe(false);
  expect(setupState(null, { clientId: '', spreadsheetId: '' }, { connected: false }, { ds: null }, null).login).toBe(false);
});

test('setConfig saves, normalizes and tells the store; setupNow follows it', async () => {
  const { config, setConfig } = await import('../app/google');
  const { setupNow } = await import('./GetStarted');
  const seen: string[] = [];
  const off = config.subscribe(() => seen.push(config.get().spreadsheetId));
  try {
    expect(setConfig({ clientId: '  my-client  ' })).toBe(true);
    expect(config.get().clientId).toBe('my-client');
    expect(setupNow(null).clientId).toBe(true);
    // a pasted spreadsheet link is stored as its id, in the store too
    setConfig({ spreadsheetId: 'https://docs.google.com/spreadsheets/d/abcDEF123_-xyz/edit#gid=0' });
    expect(config.get().spreadsheetId).toBe('abcDEF123_-xyz');
    expect(JSON.parse(localStorage.getItem('accounts-gs-config')!).spreadsheetId).toBe('abcDEF123_-xyz');
    expect(setupNow(null).spreadsheet).toBe(true);
    expect(seen.length).toBe(2);
  } finally {
    off();
    setConfig({ clientId: '', spreadsheetId: '', email: '' });
  }
});
