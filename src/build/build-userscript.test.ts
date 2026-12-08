/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// review SEC2/OPS3: the Pages workflow bundles the userscript in a job without `bun install`. This copies only what that
// job has (sources, package.json, no node_modules anywhere above or inside) and runs the real build script there
test('the userscript bundles without node_modules', () => {
  const src = join(__dirname, '..');
  const root = mkdtempSync(join(tmpdir(), 'accounts-userscript-'));
  try {
    for (const dir of ['userscript', 'shared']) cpSync(join(src, dir), join(root, 'src', dir), { recursive: true });
    cpSync(join(src, 'build', 'build-userscript.ts'), join(root, 'src', 'build', 'build-userscript.ts'));
    cpSync(join(src, '..', 'package.json'), join(root, 'package.json'));
    expect(existsSync(join(root, 'node_modules'))).toBe(false);
    const run = Bun.spawnSync(['bun', join(root, 'src', 'build', 'build-userscript.ts')], { cwd: root, stderr: 'pipe', stdout: 'pipe' });
    expect(run.stderr.toString()).toBe('');
    expect(run.exitCode).toBe(0);
    const script = readFileSync(join(root, 'dist', 'accounts-sync.user.js'), 'utf8');
    expect(script.startsWith('// ==UserScript==')).toBe(true);
    expect(script).toContain('// @version');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
