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
