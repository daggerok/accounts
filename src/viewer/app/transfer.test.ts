/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { TRANSFER_KEYS, applySettings, collectSettings, decryptSettings, encryptSettings, fileName } from './transfer';

// few rounds here: the real count only makes guessing slow
const ROUNDS = 1000;
const store = (seed: Record<string, string>) => {
  const m = new Map(Object.entries(seed));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m };
};

test('only the setup and the view travel: never the Google token or a neighbour app key', () => {
  const s = store({ 'accounts-gs-config': '{"clientId":"c"}', 'accounts.prefs': '{}', 'accounts-google-token': 'secret', 'other-app.setting': '1' });
  expect(collectSettings(s)).toEqual({ 'accounts-gs-config': '{"clientId":"c"}', 'accounts.prefs': '{}' });
  expect(TRANSFER_KEYS).not.toContain('accounts-google-token');
  expect(TRANSFER_KEYS).toContain('accounts.taxes'); // the household of Settings -> Taxes travels too
});

test('a file opens with its password and shows nothing without it', async () => {
  const settings = { 'accounts-gs-config': '{"clientId":"my-client","spreadsheetId":"my-sheet"}' };
  const file = await encryptSettings(settings, 'correct horse', ROUNDS);
  const text = JSON.stringify(file);
  expect(text).not.toContain('my-client');
  expect(text).not.toContain('my-sheet');
  expect(await decryptSettings(text, 'correct horse')).toEqual(settings);
  expect(await decryptSettings(text, 'wrong horse')).toBe('wrong-password');
});

test('two exports of the same settings differ: the salt and the nonce are new each time', async () => {
  const a = await encryptSettings({}, 'password1', ROUNDS);
  const b = await encryptSettings({}, 'password1', ROUNDS);
  expect(a.salt).not.toBe(b.salt);
  expect(a.data).not.toBe(b.data);
});

test('a changed file and a file of something else are refused', async () => {
  const file = await encryptSettings({ 'accounts.lang': 'ru' }, 'password1', ROUNDS);
  const last = file.data.slice(-4);
  const cut = { ...file, data: file.data.slice(0, -4) + (last === 'AAAA' ? 'BBBB' : 'AAAA') };
  expect(await decryptSettings(JSON.stringify(cut), 'password1')).toBe('wrong-password');
  expect(await decryptSettings('not json', 'password1')).toBe('not-ours');
  expect(await decryptSettings(JSON.stringify({ ...file, app: 'other' }), 'password1')).toBe('not-ours');
  expect(await decryptSettings('null', 'password1')).toBe('not-ours');
});

test('a file writes only the keys this app exports', async () => {
  const file = await encryptSettings({ 'accounts.lang': 'ru', 'accounts-google-token': 'x', 'other-app.setting': 'y' } as Record<string, string>, 'password1', ROUNDS);
  const read = await decryptSettings(JSON.stringify(file), 'password1');
  expect(read).toEqual({ 'accounts.lang': 'ru' });
  const s = store({});
  expect(applySettings({ 'accounts.lang': 'ru', 'other-app.setting': 'y' }, s)).toBe(1);
  expect(Array.from(s.m.keys())).toEqual(['accounts.lang']);
});

test('the file is named by the app and the day', () => {
  expect(fileName('2026-11-27')).toBe('accounts-settings-2026-11-27.json');
});

test('a file exported while the app had its earlier name still opens: its keys get their new names', async () => {
  const earlier = { 'fidelity-accounts-gs-config': '{"clientId":"c"}', 'fidelity-accounts.prefs': '{"tab":"positions"}', 'fidelity-accounts-google-token': 'never travels', 'other-app.setting': '1' };
  const file = { ...(await encryptSettings(earlier, 'password1', ROUNDS)), app: 'fidelity-accounts' };
  expect(await decryptSettings(JSON.stringify(file), 'password1')).toEqual({ 'accounts-gs-config': '{"clientId":"c"}', 'accounts.prefs': '{"tab":"positions"}' });
  expect(await decryptSettings(JSON.stringify({ ...file, app: 'someone-else' }), 'password1')).toBe('not-ours');
});
