/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Type check without a tsconfig (review OPS6, owner 2026-12-08): Parcel and Bun strip types unchecked, so this is the
// only place a type error shows up in CI. It mirrors the workspace's `tc/check.sh` (esnext mode): every file of `src` is
// checked on its own with inline options, no automatic @types (`--types ""`, an empty typeRoots), so a file must carry its
// own `/// <reference types="bun" />` and the like, exactly what the IDE shows for a project without a tsconfig.
// usage: bun src/build/typecheck.ts [file ...]   (default: every .ts and .tsx file under src)
import { readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const root = join(__dirname, '..', '..');
const TSC = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
const LIMIT = 8;

export function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...sourceFiles(p));
    else if (/\.tsx?$/.test(e.name)) out.push(p);
  }
  return out.sort();
}

export function tscArgs(file: string, typeRoots: string): string[] {
  return [
    TSC, '--noEmit', '--strict', '--skipLibCheck', '--allowImportingTsExtensions', '--jsx', 'react-jsx',
    '--typeRoots', typeRoots, '--types', '', '--target', 'esnext', '--module', 'esnext', '--moduleResolution', 'bundler',
    '--pretty', 'false', file,
  ];
}

/** the `error TS` lines of one file; a crash of tsc without such a line is an error too, never a silent pass */
export async function checkFile(file: string, typeRoots: string): Promise<string[]> {
  const proc = Bun.spawn(['bun', ...tscArgs(file, typeRoots)], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const [text, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  const errors = text.split('\n').filter((l) => l.includes('error TS'));
  if (code !== 0 && errors.length === 0) errors.push(`${relative(root, file)}: tsc exited ${code}: ${(text + err).slice(0, 300)}`);
  return errors;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const files = args.length ? args.map((a) => resolve(a)) : sourceFiles(join(root, 'src'));
  const typeRoots = mkdtempSync(join(tmpdir(), 'accounts-typecheck-'));
  const errors: string[] = [];
  try {
    let next = 0;
    await Promise.all(Array.from({ length: LIMIT }, async () => {
      while (next < files.length) errors.push(...await checkFile(files[next++]!, typeRoots));
    }));
  } finally {
    rmSync(typeRoots, { recursive: true, force: true });
  }
  if (errors.length) {
    console.error(errors.sort().join('\n'));
    console.error(`typecheck: ${errors.length} error(s) in ${files.length} files`);
    process.exitCode = 1;
  } else console.log(`typecheck: ${files.length} files clean`);
}

if (require.main === module) main().catch((err: unknown) => { console.error(err); process.exitCode = 1; });
