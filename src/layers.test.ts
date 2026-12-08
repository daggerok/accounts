// The import layers (review TS4): shared imports nothing outside shared, the viewer's app layer never imports its ui
// layer, and the viewer never imports the userscript. A guard by reading the import lines of every source file
import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const SRC = __dirname;
const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+'([^']+)'|(?:^|\n)\s*import\s+'([^']+)'|import\(\s*'([^']+)'\s*\)/g;

/** every relative import of every non-test source file under `folder`: [file, resolved folder of the target] */
function importsOf(folder: string): { file: string; target: string }[] {
  const out: { file: string; target: string }[] = [];
  for (const rel of Array.from(new Glob('**/*.{ts,tsx}').scanSync({ cwd: join(SRC, folder) }))) {
    if (/\.test\.tsx?$/.test(rel) || rel.includes('fixtures/')) continue;
    const file = join(SRC, folder, rel);
    const text = readFileSync(file, 'utf8');
    for (const m of Array.from(text.matchAll(IMPORT))) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec || !spec.startsWith('.')) continue;
      out.push({ file: relative(SRC, file), target: relative(SRC, resolve(dirname(file), spec)) });
    }
  }
  return out;
}

test('shared imports nothing outside shared', () => {
  const bad = importsOf('shared').filter((i) => !i.target.startsWith('shared'));
  expect(bad).toEqual([]);
});

test('the viewer app layer never imports the ui layer', () => {
  const bad = importsOf('viewer/app').filter((i) => i.target.startsWith('viewer/ui'));
  expect(bad).toEqual([]);
});

test('the viewer never imports the userscript', () => {
  const bad = importsOf('viewer').filter((i) => i.target.startsWith('userscript'));
  expect(bad).toEqual([]);
});

test('the scan sees imports (the guard is not blind)', () => {
  expect(importsOf('viewer/ui').some((i) => i.target === 'viewer/app/format')).toBe(true);
});
