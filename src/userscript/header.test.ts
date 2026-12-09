/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { userscriptHeader } from './header';

test('header: markers, version, matches, grants; localhost only in the dev build; no secrets', () => {
  const h = userscriptHeader('1.2.3');
  expect(h.startsWith('// ==UserScript==')).toBe(true);
  expect(h).toContain('// ==/UserScript==');
  expect(h).toContain('@version      1.2.3');
  expect(h).toContain('@match        https://digital.fidelity.com/ftgw/digital/portfolio/*');
  expect(h).toContain('@match        https://digital.fidelity.com/prgw/digital/login/*');
  expect(h).toContain('@match        https://digital.fidelity.com/prgw/digital/signin/*');
  expect(h).toContain('@match        https://daggerok.github.io/accounts/*');
  expect(h).toContain('@match        https://mykplan.adp.com/ParticipantSecure_Net/*');
  expect(h).toContain('@match        https://online.adp.com/signin/*');
  expect(h).toContain('@match        https://mykplan.adp.com/ParticipantNonSecure_Net/ISITimeout.html*'); // the timed-out session's Log Off page
  expect(h).toContain('@match        https://mykplan.adp.com/ParticipantNonSecure_Net/ISIlogout.html*'); // the other Log Off page
  expect(h).toContain('@match        https://mykplan.adp.com/\n'); // the start page alone (entry.ts)
  expect(h).toContain('@grant        window.focus'); // a hidden sign-in comes to the front
  expect(h).toContain('@match        https://workforcenow.adp.com/*'); // the ADP pay statements, read only
  expect(h).toContain('@match        https://sorry.adp.com/*'); // ADP's maintenance page
  expect(h).toContain('@grant        unsafeWindow'); // the worker id of the Workforce page
  expect(h).toContain('@updateURL    https://daggerok.github.io/accounts/accounts-sync.user.js');
  // the Tampermonkey identity is the earlier one: the script installs over the copy the owner has
  expect(h).toContain('@name         fidelity-accounts sync');
  expect(h).toContain('@namespace    https://github.com/daggerok/fidelity-accounts');
  expect(h).not.toContain('localhost');
  expect(userscriptHeader('1.2.3', true)).toContain('@match        http://localhost:1237/*');
  expect(h).not.toMatch(/token|secret|password/i);
  // cross-origin reads: Google Sheets, and Fidelity's screeners and price history for the betas, nothing else
  expect(h.match(/@connect\s+\S+/g)).toEqual(['@connect      sheets.googleapis.com', '@connect      research2.fidelity.com', '@connect      fastquote.fidelity.com']);
  // every GM_* the code calls is granted
  const src = ['main.ts', 'common.ts', 'portfolio.ts', 'login.ts', 'viewer-bridge.ts', 'mykplan.ts', 'workforce.ts', 'gm.ts', 'sheets-gm.ts', 'inject.ts', 'beta-sync.ts', 'workforce-sync.ts'].map((f) => readFileSync(join(__dirname, f), 'utf8')).join('\n');
  const used = Array.from(new Set(src.match(/\bGM_[A-Za-z]+/g) ?? []));
  used.forEach((g) => expect(h).toContain(`@grant        ${g}`));
});
