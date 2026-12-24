/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterEach, describe, expect, test } from 'bun:test';
import { NO_SHEETS_ACCESS, SheetsError } from './client';
import { CONFIG_KEY, GoogleAuth, SCOPE, accountEmail, authFailed, grantsSheets, hintOf, loadConfig, mask, maskSpreadsheetUrl, parseSpreadsheetId, renewDue, saveConfig, type Gis, type GsConfig } from './gis';

// placeholders only: no real client id, spreadsheet id or token anywhere in tests
const SHEET_ID = 'sheet_ID-0123456789abcdef';

type G = { localStorage?: unknown };
const g = globalThis as unknown as G;
const saved = g.localStorage;

function memoryStorage(): Storage {
  const m: Record<string, string> = {};
  return {
    getItem: (k: string) => (k in m ? m[k] : null),
    setItem: (k: string, v: string) => { m[k] = String(v); },
    removeItem: (k: string) => { delete m[k]; },
    clear: () => { Object.keys(m).forEach((k) => delete m[k]); },
    key: (i: number) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
  };
}

afterEach(() => { g.localStorage = saved; });

describe('parseSpreadsheetId', () => {
  test.each([
    ['https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit#gid=0', SHEET_ID],
    ['https://docs.google.com/spreadsheets/d/' + SHEET_ID, SHEET_ID],
    ['  ' + SHEET_ID + '  ', SHEET_ID],
    ['', ''],
    ['https://example.com/not a sheet', ''],
  ])('%s', (input, id) => expect(parseSpreadsheetId(input)).toBe(id));
});

describe('config in localStorage', () => {
  test('save and load, a pasted URL stored as its id, no token key', () => {
    g.localStorage = memoryStorage();
    expect(saveConfig({ clientId: ' client.example ', spreadsheetId: 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit', email: 'me@example.com' })).toBe(true);
    expect(loadConfig()).toEqual({ clientId: 'client.example', spreadsheetId: SHEET_ID, email: 'me@example.com' });
    const raw = (g.localStorage as Storage).getItem(CONFIG_KEY) || '';
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['clientId', 'email', 'spreadsheetId']);
    saveConfig({ email: '' });
    expect(loadConfig().clientId).toBe('client.example');
  });

  test('broken JSON and a throwing storage read as empty, saving reports false', () => {
    g.localStorage = memoryStorage();
    (g.localStorage as Storage).setItem(CONFIG_KEY, '{oops');
    expect(loadConfig()).toEqual({ clientId: '', spreadsheetId: '', email: '' });
    g.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(loadConfig()).toEqual({ clientId: '', spreadsheetId: '', email: '' });
    expect(saveConfig({ clientId: 'x' })).toBe(false);
  });

  test('mask keeps only the edges', () => {
    expect(mask('abcdefghijklmnop')).toBe('abcd••••••••mnop');
    expect(mask('short')).toBe('•••••');
    expect(maskSpreadsheetUrl('https://docs.google.com/spreadsheets/d/1abcdefghijXYZ/edit')).toBe('https://docs.google.com/spreadsheets/d/1ab••••••••••••••••XYZ/edit');
    expect(maskSpreadsheetUrl('')).toBe('');
  });
});

describe('GoogleAuth', () => {
  function fakeGis(expiresIn = 3600) {
    const prompts: string[] = [];
    let n = 0;
    const gis: Gis = {
      accounts: {
        oauth2: {
          initTokenClient: (o) => ({
            requestAccessToken: (r) => {
              prompts.push(r.prompt);
              n += 1;
              const token = 'tok-' + n;
              setTimeout(() => o.callback({ access_token: token, expires_in: expiresIn }), 0);
            },
          }),
          revoke: () => { /* nothing */ },
        },
      },
    };
    return { gis, prompts };
  }

  const cfg = (c: Partial<GsConfig> = {}) => (): GsConfig => ({ clientId: 'client.example', spreadsheetId: SHEET_ID, email: '', ...c });

  test('a saved token is used again until it expires, with no Google window', async () => {
    let now = 1000000;
    const f = fakeGis(3600);
    const auth = new GoogleAuth({ config: cfg(), gis: async () => f.gis, now: () => now });
    expect(auth.restore({ value: 'saved', expiresAt: now + 30_000 })).toBe(false); // under the one-minute margin
    expect(auth.restore({ value: 'saved', expiresAt: now + 600_000 })).toBe(true);
    expect(auth.connected).toBe(true);
    expect(await auth.get()).toBe('saved');
    expect(f.prompts).toEqual([]);
    now += 560_000; // close to expiry: renewed silently (consented before), never the consent screen
    expect(await auth.get()).toBe('tok-1');
    expect(f.prompts).toEqual(['']);
  });

  test('consent on the first connect, silent after; tokens reused until near expiry', async () => {
    let now = 1000000;
    const f = fakeGis(3600);
    const auth = new GoogleAuth({ config: cfg(), gis: async () => f.gis, now: () => now });
    await auth.connect();
    expect(f.prompts).toEqual(['consent']);
    expect(await auth.get()).toBe('tok-1');
    now += 3600 * 1000 - 30000; // under a minute left
    expect(await auth.get()).toBe('tok-2');
    expect(await auth.get(true)).toBe('tok-3');
    await auth.connect();
    expect(f.prompts).toEqual(['consent', '', '', '']);
  });

  test('a saved email means connected before: no consent', async () => {
    const f = fakeGis();
    const auth = new GoogleAuth({ config: cfg({ email: 'me@example.com' }), gis: async () => f.gis });
    await auth.connect();
    expect(f.prompts).toEqual(['']);
  });

  test('a failed forced renew keeps the token that still works', async () => {
    let fail = false;
    let n = 0;
    const gis: Gis = { accounts: { oauth2: {
      initTokenClient: (o) => ({ requestAccessToken: () => { n += 1; setTimeout(() => (fail ? o.error_callback?.({ type: 'popup_failed_to_open' }) : o.callback({ access_token: 'tok-' + n, expires_in: 3600 })), 0); } }),
      revoke: () => { /* nothing */ },
    } } };
    const auth = new GoogleAuth({ config: cfg(), gis: async () => gis });
    expect(await auth.get()).toBe('tok-1');
    fail = true;
    await expect(auth.get(true)).rejects.toThrow('popup_failed_to_open');
    expect(auth.peek()?.value).toBe('tok-1');
    expect(await auth.get()).toBe('tok-1');
  });

  test('concurrent renewals share one request', async () => {
    const f = fakeGis();
    const auth = new GoogleAuth({ config: cfg(), gis: async () => f.gis });
    const both = await Promise.all([auth.get(), auth.get()]);
    expect(both).toEqual(['tok-1', 'tok-1']);
    expect(f.prompts).toHaveLength(1);
  });

  test('no client id, an error response and disconnect fail clearly', async () => {
    const f = fakeGis();
    await expect(new GoogleAuth({ config: cfg({ clientId: '' }), gis: async () => f.gis }).get()).rejects.toThrow('Client ID');
    const denied: Gis = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { setTimeout(() => o.callback({ error: 'access_denied' }), 0); } }), revoke: () => { /* nothing */ } } } };
    await expect(new GoogleAuth({ config: cfg(), gis: async () => denied }).get()).rejects.toThrow('access_denied');
    const auth = new GoogleAuth({ config: cfg(), gis: async () => f.gis });
    await auth.connect();
    auth.disconnect();
    expect(auth.peek()).toBeNull();
    await expect(auth.get()).rejects.toThrow('disconnected');
    // the same page connects again: the consent window, though it connected a moment ago
    await auth.connect();
    expect(f.prompts.slice(-2)).toEqual(['consent', 'consent']);
  });
});

describe('the Google Sheets scope of a sign-in', () => {
  const S = 'https://www.googleapis.com/auth/spreadsheets';
  test('granted only when it is in the list; an answer without the list is let through', () => {
    expect(grantsSheets(`openid ${S} https://www.googleapis.com/auth/userinfo.email`)).toBe(true);
    expect(grantsSheets('openid https://www.googleapis.com/auth/userinfo.email')).toBe(false);
    expect(grantsSheets(`${S}.readonly openid`)).toBe(false);
    expect(grantsSheets('')).toBe(false);
    expect(grantsSheets(undefined)).toBe(true);
  });

  test('a sign-in without it gives no token, and the next connect asks for consent until it is there', async () => {
    const prompts: string[] = [];
    let scope = 'openid email';
    const gis: Gis = { accounts: { oauth2: {
      initTokenClient: (o) => ({ requestAccessToken: (r) => { prompts.push(r.prompt); setTimeout(() => o.callback({ access_token: 'tok', expires_in: 3600, scope }), 0); } }),
      revoke: () => { /* nothing */ },
    } } };
    const auth = new GoogleAuth({ config: () => ({ clientId: 'client.example', spreadsheetId: SHEET_ID, email: 'me@example.com' }), gis: async () => gis });
    const err = await auth.connect().catch((e: unknown) => e);
    expect((err as Error).message).toBe(NO_SHEETS_ACCESS);
    expect(authFailed(err)).toBe(true);
    expect(auth.peek()).toBeNull();
    scope = `openid ${S}`;
    await auth.connect();
    expect(auth.peek()?.value).toBe('tok');
    await auth.connect();
    expect(prompts).toEqual(['', 'consent', '']);
    auth.forgetUnscoped(); // Sheets refused a token restored or let through
    expect(auth.peek()).toBeNull();
    await auth.connect();
    expect(prompts[3]).toBe('consent');
  });
});

describe('authFailed', () => {
  const conf = (): GsConfig => ({ clientId: 'client.example', spreadsheetId: SHEET_ID, email: '' });
  test('a Sheets 401 and every sign-in failure of GoogleAuth need ☁️ again', async () => {
    expect(authFailed(new SheetsError('Google Sheets 401 on read fidelity_updates: x (sign in to Google again)', 401))).toBe(true);
    const denied: Gis = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { setTimeout(() => o.callback({ error: 'access_denied' }), 0); } }), revoke: () => { /* nothing */ } } } };
    const err = await new GoogleAuth({ config: conf, gis: async () => denied }).get().catch((e: unknown) => e);
    expect(authFailed(err)).toBe(true);
    const popup: Gis = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { setTimeout(() => o.error_callback?.({ type: 'popup_failed_to_open' }), 0); } }), revoke: () => { /* nothing */ } } } };
    expect(authFailed(await new GoogleAuth({ config: conf, gis: async () => popup }).get().catch((e: unknown) => e))).toBe(true);
    const off = new GoogleAuth({ config: conf, gis: async () => denied });
    off.disconnect();
    expect(authFailed(await off.get().catch((e: unknown) => e))).toBe(true);
  });

  test('offline, a 5xx, a 403, a missing spreadsheet or GIS not loading leave the sign-in alone', () => {
    expect(authFailed(new SheetsError('Google Sheets 403 on read fidelity_updates: x', 403))).toBe(false);
    expect(authFailed(new TypeError('Failed to fetch'))).toBe(false);
    expect(authFailed(new SheetsError('Google Sheets 503 on read fidelity_updates: x', 503))).toBe(false);
    expect(authFailed(new SheetsError('Google Sheets 404 on read fidelity_updates: x (spreadsheet not found: check its URL)', 404))).toBe(false);
    expect(authFailed(new Error('Google Identity Services failed to load (blocked or offline?)'))).toBe(false);
    expect(authFailed('nope')).toBe(false);
    expect(authFailed(null)).toBe(false);
  });
});

describe('fewer Google windows (owner 2026-12-02)', () => {
  test('the login_hint is the saved email; the old marker "consented" gives none', async () => {
    const hints: Array<string | undefined> = [];
    const gis: Gis = { accounts: { oauth2: {
      initTokenClient: (o) => ({ requestAccessToken: () => { hints.push(o.login_hint); setTimeout(() => o.callback({ access_token: 't', expires_in: 3600 }), 0); } }),
      revoke: () => { /* nothing */ },
    } } };
    const config = (email: string) => (): GsConfig => ({ clientId: 'client.example', spreadsheetId: SHEET_ID, email });
    await new GoogleAuth({ config: config('me@example.com'), gis: async () => gis }).connect();
    await new GoogleAuth({ config: config('consented'), gis: async () => gis }).connect();
    expect(hints).toEqual(['me@example.com', undefined]);
    expect([hintOf(' me@example.com '), hintOf('consented'), hintOf(''), hintOf('a@b@c')]).toEqual(['me@example.com', undefined, undefined, undefined]);
    expect(SCOPE.split(' ')).toEqual(['https://www.googleapis.com/auth/spreadsheets', 'openid', 'email']);
  });

  test("the account's email from userinfo, '' on any failure", async () => {
    const seen: string[] = [];
    const ok = async (url: string, init: RequestInit) => { seen.push(url + ' ' + String((init.headers as Record<string, string>).Authorization)); return new Response(JSON.stringify({ email: 'me@example.com' })); };
    expect(await accountEmail(ok, 'tok')).toBe('me@example.com');
    expect(seen).toEqual(['https://www.googleapis.com/oauth2/v3/userinfo Bearer tok']);
    expect(await accountEmail(async () => new Response('no', { status: 401 }), 'old')).toBe('');
    expect(await accountEmail(async () => { throw new Error('offline'); }, 'tok')).toBe('');
    expect(await accountEmail(async () => new Response(JSON.stringify({})), 'tok')).toBe('');
  });

  test('a renewal is due in the last 15 minutes of a token', () => {
    const now = 1_000_000;
    expect([renewDue(now + 16 * 60_000, now), renewDue(now + 14 * 60_000, now), renewDue(now - 1, now)]).toEqual([false, true, true]);
  });
});
