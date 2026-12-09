/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The saved Fidelity login never leaves the script (owner 2026-11-23: "these creds will be never sent to anywhere"):
// the password is read only to type it into Fidelity's own login form; the viewer learns only "saved or not"; no other
// file of the script, the viewer or the shared code touches it
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

test('the password is used only to type it into the login form', () => {
  // every line that names the password, and why it may
  const allowed: Array<[string, RegExp]> = [
    ['userscript/signin.ts', /export interface Login \{ user: string; pass: string \}/], // its type
    ['userscript/signin.ts', /if \(!allow\.pass\)/], // a flag of the 30-minute rule, not the password
    ['userscript/login.ts', /if \(plan\.user \|\| plan\.pass\) \{/], // the same flag (planSignin): only a tab that may type claims the sign-in
    ['userscript/signin.ts', /typeInto\(f\.pass, login\.pass\)/], // typed into Fidelity's login form
    ['userscript/common.ts', /save: \(user: string, pass: string\) => \{ gmSet\(k\.login, \{ user, pass \}\)/], // 🔑 Save into Tampermonkey storage (Fidelity's or ADP's key)
    // the viewer hands a login to the script once (⚙️ Settings), the script keeps it in Tampermonkey storage
    ['userscript/viewer-bridge.ts', /if \(m\.type === 'accounts:login-set' && m\.user && m\.pass\) hooks\.save\(m\.user, m\.pass\)/],
    ['viewer/app/logins.ts', /export function saveLogin\(site: LoginSite, user: string, pass: string\): void \{/],
    // the one message that carries it, viewer -> script on the page itself (shared/bridge.ts)
    ['shared/bridge.ts', /\| \{ type: 'accounts:login-set'; site: LoginSite; user: string; pass: string \}/],
  ];
  const uses = files(SRC).flatMap((f) => readFileSync(f, 'utf8').split('\n').map((line) => ({ f: f.slice(SRC.length + 1), line }))
    .filter((x) => /\blogin\.pass\b|\.pass\)|\bpass:\s*string/.test(x.line)));
  uses.forEach((u) => { if (!allowed.some(([f, re]) => f === u.f && re.test(u.line))) throw new Error(`unexpected use of the password in ${u.f}: ${u.line.trim()}`); });
  expect(uses.some((u) => /typeInto\(f\.pass, login\.pass\)/.test(u.line))).toBe(true);
});

test('the login key is read only for the login form and the panel; the viewer gets a boolean', () => {
  // the script's roles (main.ts picks one by the address) and what they share
  const main = ['main.ts', 'common.ts', 'portfolio.ts', 'login.ts', 'viewer-bridge.ts', 'mykplan.ts', 'workforce.ts', 'jobs.ts'].flatMap((f) => readFileSync(join(SRC, 'userscript', f), 'utf8').split('\n'));
  // every line that names a login key (Fidelity's LOGIN_KEY, ADP's ADP_LOGIN_KEY, or k.login of KEYS), its declaration and imports aside
  const lines = main.filter((l) => /LOGIN_KEY|k\.login\b/.test(l) && !/^(export )?const (ADP_)?LOGIN_KEY/.test(l.trim()) && !/^import /.test(l));
  lines.forEach((l) => {
    const ok = /\?\.user \?\? null/.test(l) // the panel shows the masked user name
      || /gmSet\(k\.login, \{ user, pass \}\)/.test(l) // 🔑 Save
      || /gmDelete\(k\.login\)/.test(l) // 🔑 Forget
      || /const login = gmGet<Login \| null>\(k\.login, null\);/.test(l) // the login page, typed into the form
      || /^\s*(fidelity|adp): \{ login: (ADP_)?LOGIN_KEY, /.test(l) // the key of each site in KEYS
      || /^\s*\[LOGIN_KEY, ADP_LOGIN_KEY, .*\]\.forEach\(\(key\) => gmWatch\(key, postLogins\)\);$/.test(l) // a change of a login posts its state (masked) to the viewer
      || /saved: !!/.test(l); // the viewer: only whether one is saved
    if (!ok) throw new Error(`unexpected use of the login: ${l.trim()}`);
  });
  expect(lines.length).toBeGreaterThan(0);
  // nothing that leaves the script (Sheets, the dataset, JSON export) knows the Login type
  ['sheets-gm.ts', 'sheets-queue.ts', 'history-sync.ts', 'inject.ts', 'read.ts'].forEach((f) => expect(readFileSync(join(SRC, 'userscript', f), 'utf8')).not.toMatch(/\bLogin\b|LOGIN_KEY/));
});
