/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Two imports of one name in a file: the bundler keeps one of them without a word, so a call reaches the wrong function
// (seen 2026-11-30: the 401k reader called the Fidelity daily values reader, "accounts is not iterable" on mykplan)
const SRC = join(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir).reduce<string[]>((all, f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? all.concat(files(p)) : /\.tsx?$/.test(f) ? all.concat(p) : all;
}, []);

test('no file imports the same name twice', () => {
  const twice: string[] = [];
  files(SRC).forEach((f) => {
    const seen = new Set<string>();
    Array.from(readFileSync(f, 'utf8').matchAll(/^import\s+(?:type\s+)?\{([^}]*)\}\s+from/gm)).forEach((m) => {
      m[1]!.split(',').map((x) => x.trim().replace(/^type\s+/, '')).filter(Boolean).forEach((spec) => {
        const local = spec.split(/\s+as\s+/).pop()!.trim();
        if (seen.has(local)) twice.push(`${f.slice(SRC.length + 1)}: ${local}`);
        seen.add(local);
      });
    });
  });
  expect(twice).toEqual([]);
});
