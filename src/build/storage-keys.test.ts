/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Every name this app keeps in the browser carries the app's own prefix (owner 2026-11-30: "whole our app any setting
// we must always do prefixing or namespacing so we will not mess around with similar or clashing names in our browser
// store"): localStorage and sessionStorage keys, Tampermonkey keys, the IndexedDB database. daggerok.github.io holds
// every app of the owner, so a bare "prefs" or "theme" would clash. The keys inside the IndexedDB database `accounts`
// (dataset, transactions, adp) are namespaced by the database
const SRC = join(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir).reduce<string[]>((all, f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? all.concat(files(p)) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? all.concat(p) : all;
}, []);
const OURS = /^(accounts|fidelity-accounts)([.-]|$)/; // fidelity-accounts: the earlier name, read once to move it (shared/rename.ts)

test('every browser storage name starts with the app prefix', () => {
  const bad: string[] = [];
  let seen = 0;
  files(SRC).forEach((f) => {
    const text = readFileSync(f, 'utf8');
    const rel = f.slice(SRC.length + 1);
    const names: string[] = [];
    // const SOMETHING_KEY = '...', storeKey="...", a literal given to a storage call, the database name
    Array.from(text.matchAll(/\bconst ([A-Z_]*KEY|PREFIX|DB|WATCH_MIRROR|FILE_APP) = '([^']*)'/g)).forEach((m) => { if (!/CACHE_KEY$/.test(m[1]!)) names.push(m[2]!); });
    Array.from(text.matchAll(/storeKey="([^"]*)"/g)).forEach((m) => names.push(m[1]!));
    Array.from(text.matchAll(/(?:localStorage|sessionStorage)\??\.(?:getItem|setItem|removeItem)\('([^']*)'/g)).forEach((m) => names.push(m[1]!));
    seen += names.length;
    names.forEach((n) => { if (!OURS.test(n)) bad.push(`${rel}: ${n}`); });
  });
  expect(seen).toBeGreaterThan(30); // the scan finds the names at all
  expect(bad).toEqual([]);
});
