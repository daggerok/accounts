/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFile, sourceFiles } from './typecheck';

// review OPS6: the CI checker must fail on a real type error and must not give a file the types of another one
test('checkFile reports a type error, a missing reference types and passes a clean file', async () => {
  // inside the repo (ignored .check): the files must find node_modules/@types/node like a real source file
  const check = join(__dirname, '..', '..', '.check');
  mkdirSync(check, { recursive: true });
  const dir = mkdtempSync(join(check, 'typecheck-test-'));
  const empty = mkdtempSync(join(tmpdir(), 'accounts-typecheck-roots-'));
  try {
    const bad = join(dir, 'bad.ts');
    const noRef = join(dir, 'no-ref.ts');
    const good = join(dir, 'good.ts');
    writeFileSync(bad, '/// <reference lib="esnext" />\nexport const n: number = "text";\n');
    writeFileSync(noRef, '/// <reference lib="esnext" />\nexport const home = process.env.HOME;\n');
    writeFileSync(good, '/// <reference types="node" />\n/// <reference lib="esnext" />\nexport const home = process.env.HOME;\n');
    expect((await checkFile(bad, empty)).join('\n')).toContain('TS2322');
    expect((await checkFile(noRef, empty)).join('\n')).toContain('process');
    expect(await checkFile(good, empty)).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(empty, { recursive: true, force: true });
  }
}, 60_000);

test('sourceFiles lists ts and tsx files of src, sorted', () => {
  const files = sourceFiles(join(__dirname, '..'));
  expect(files).toContain(join(__dirname, 'typecheck.ts'));
  expect(files.every((f) => /\.tsx?$/.test(f))).toBe(true);
  expect([...files].sort()).toEqual(files);
});
