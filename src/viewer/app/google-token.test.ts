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
