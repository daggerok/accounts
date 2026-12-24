/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';

beforeAll(() => GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' }));
afterAll(() => GlobalRegistrator.unregister());
// only the keys these tests set, never clear(): the rule of the shared origin, kept in tests too
beforeEach(() => {
  ['accounts-google-token', 'other-app.setting'].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
});

// SEC3 option a (architect review 2026-12-08): every app on daggerok.github.io shares one localStorage, so the Google
// token lives in this tab's sessionStorage only
test('handOff keeps the token in this tab only, nothing in the shared localStorage', async () => {
  const { auth, handOff, TOKEN_KEY } = await import('./google');
  expect(auth.restore({ value: 'tok-1', expiresAt: Date.now() + 3_600_000 })).toBe(true);
  handOff();
  expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  expect(Object.keys(localStorage).some((k) => k.includes('google-token'))).toBe(false);
  expect(JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null')).toMatchObject({ value: 'tok-1' });
});

test('the token an earlier version left in localStorage is removed once, a neighbour app key stays', async () => {
  const { forgetSharedToken, TOKEN_KEY } = await import('./google');
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ value: 'old', expiresAt: Date.now() + 1000 }));
  localStorage.setItem('other-app.setting', '1');
  expect(forgetSharedToken()).toBe(true);
  expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  expect(forgetSharedToken()).toBe(false);
  expect(localStorage.getItem('other-app.setting')).toBe('1');
});

test('a reload in the same tab reconnects from the tab copy; the shared copy is never read', async () => {
  const { forgetSharedToken, TOKEN_KEY } = await import('./google');
  const tok = JSON.stringify({ value: 'tab', expiresAt: Date.now() + 3_600_000 });
  sessionStorage.setItem(TOKEN_KEY, tok);
  localStorage.setItem(TOKEN_KEY, tok);
  forgetSharedToken();
  expect(sessionStorage.getItem(TOKEN_KEY)).toBe(tok);
  expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
});

// a token Sheets rejected in a site tab before its time: renewed at the next click only, handed over, once
test('a rejected token is renewed at the next click, never before, and the new one goes to the script', async () => {
  const { auth, autoConnectGoogle, sheets, TOKEN_KEY } = await import('./google');
  const { rejectedTokens } = await import('./data');
  const { saveConfig } = await import('../../shared/sheets/gis');
  const g = globalThis as unknown as { google?: unknown };
  const realFetch = window.fetch;
  let asked = 0;
  g.google = { accounts: { oauth2: { revoke: () => {}, initTokenClient: (o: { callback: (r: unknown) => void }) => ({ requestAccessToken: () => { asked++; o.callback({ access_token: `new-${asked}`, expires_in: 3600 + asked }); } }) } } };
  // the sheet itself answers with nothing: made-up empty tabs
  window.fetch = (async () => new Response('{}', { status: 200 })) as unknown as typeof window.fetch;
  const handed: string[] = [];
  const post = window.postMessage;
  window.postMessage = ((m: { type?: string; json?: string }) => { if (m.type === 'accounts:google') handed.push((JSON.parse(m.json!) as { token: string }).token); }) as typeof window.postMessage;
  const settle = () => new Promise((r) => setTimeout(r, 20));
  const click = async () => { document.dispatchEvent(new Event('pointerdown')); await settle(); };
  try {
    saveConfig({ clientId: 'demo-client', spreadsheetId: 'demo-book', email: 'demo@example.com' });
    const old = Date.now() + 3_000_000;
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ value: 'old', expiresAt: old }));
    autoConnectGoogle();
    await settle();
    expect(sheets.get().connected).toBe(true);
    await click();
    expect(asked).toBe(0); // a good token: no window
    rejectedTokens.set([old]);
    await settle();
    expect(asked).toBe(0); // waits for the gesture
    await click();
    expect(asked).toBe(1);
    expect(handed[handed.length - 1]).toBe('new-1');
    expect(JSON.parse(sessionStorage.getItem(TOKEN_KEY)!)).toMatchObject({ value: 'new-1' });
    await click();
    expect(asked).toBe(1);
    // the mark of a replaced token asks for nothing
    rejectedTokens.set([old, old + 1]);
    await click();
    expect(asked).toBe(1);
    // the new one rejected at once too: ☁️ instead of a window at every click
    rejectedTokens.set([auth.peek()!.expiresAt]);
    await click();
    expect(asked).toBe(1);
    expect(sheets.get()).toMatchObject({ connected: false, error: 'Google does not accept the sign-in right after a renewal; press ☁️' });
  } finally {
    window.fetch = realFetch;
    window.postMessage = post;
    delete g.google;
    auth.disconnect();
    rejectedTokens.set([]);
    ['accounts-gs-config', 'accounts-google-token', 'accounts-sheet-seen'].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
  }
});

// owner 2026-12-24: "connected to Google", then a 403 "insufficient authentication scopes" blamed on the spreadsheet
test('a sign-in without the Google Sheets box: not connected, no token to the script, consent at the next connect', async () => {
  const { auth, connectGoogle, disconnectGoogle, sheets, TOKEN_KEY } = await import('./google');
  const { NO_SHEETS_ACCESS } = await import('../../shared/sheets/client');
  const { loadConfig, saveConfig } = await import('../../shared/sheets/gis');
  const g = globalThis as unknown as { google?: unknown };
  const realFetch = window.fetch;
  const post = window.postMessage;
  const prompts: string[] = [];
  const handed: string[] = [];
  let scope: string | undefined = 'openid email';
  g.google = { accounts: { oauth2: { revoke: () => {}, initTokenClient: (o: { callback: (r: unknown) => void }) => ({ requestAccessToken: (r: { prompt: string }) => { prompts.push(r.prompt); o.callback({ access_token: 'demo', expires_in: 3600, scope }); } }) } } };
  window.fetch = (async () => new Response(JSON.stringify({ error: { message: 'Request had insufficient authentication scopes.' } }), { status: 403 })) as unknown as typeof window.fetch;
  window.postMessage = ((m: { type?: string; json?: string }) => { if (m.type === 'accounts:google') handed.push((JSON.parse(m.json!) as { token: string }).token); }) as typeof window.postMessage;
  try {
    saveConfig({ clientId: 'demo-client', spreadsheetId: 'demo-book', email: 'demo@example.com' });
    // this page's holder was disconnected by the test above: one sign-in first, so the next one is silent
    scope = undefined;
    await auth.connect(false);
    prompts.length = 0;
    scope = 'openid email';
    await connectGoogle();
    expect(sheets.get()).toMatchObject({ connected: false, error: NO_SHEETS_ACCESS });
    expect(handed.filter(Boolean)).toEqual([]);
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(loadConfig().email).toBe('');
    // Google does not say the scopes and Sheets refuses: the same words, and the script loses the token again
    scope = undefined;
    await connectGoogle();
    expect(prompts).toEqual(['', 'consent']);
    expect(sheets.get()).toMatchObject({ connected: false, busy: false, error: NO_SHEETS_ACCESS });
    expect(handed[handed.length - 1]).toBe('');
    expect(auth.peek()).toBeNull();
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
  } finally {
    window.fetch = realFetch;
    disconnectGoogle();
    window.postMessage = post;
    delete g.google;
    sheets.set((s) => ({ ...s, error: null }));
    ['accounts-gs-config', 'accounts-google-token', 'accounts-sheet-seen'].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
  }
});

test('Disconnect forgets the saved email: the next connect shows the consent window, in this tab and after a reload', async () => {
  const { connectGoogle, disconnectGoogle, sheets } = await import('./google');
  const { GoogleAuth, loadConfig, saveConfig } = await import('../../shared/sheets/gis');
  const g = globalThis as unknown as { google?: unknown };
  const realFetch = window.fetch;
  const post = window.postMessage;
  const prompts: string[] = [];
  g.google = { accounts: { oauth2: { revoke: () => {}, initTokenClient: (o: { callback: (r: unknown) => void }) => ({ requestAccessToken: (r: { prompt: string }) => { prompts.push(r.prompt); o.callback({ access_token: 'demo', expires_in: 3600 }); } }) } } };
  window.fetch = (async () => new Response('{}', { status: 200 })) as unknown as typeof window.fetch;
  window.postMessage = (() => {}) as typeof window.postMessage;
  try {
    saveConfig({ clientId: 'demo-client', spreadsheetId: 'demo-book', email: 'demo@example.com' });
    await connectGoogle();
    disconnectGoogle();
    expect(loadConfig()).toMatchObject({ clientId: 'demo-client', spreadsheetId: 'demo-book', email: '' });
    // a reload: a new holder that knows only what was saved
    await new GoogleAuth({ config: loadConfig, gis: async () => g.google as never }).connect();
    await connectGoogle();
    expect(prompts.slice(1)).toEqual(['consent', 'consent']);
  } finally {
    window.fetch = realFetch;
    disconnectGoogle();
    window.postMessage = post;
    delete g.google;
    sheets.set((s) => ({ ...s, error: null }));
    ['accounts-gs-config', 'accounts-google-token', 'accounts-sheet-seen'].forEach((k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
  }
});
