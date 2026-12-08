/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildInfo, writeBuildInfo } from './version-json';

test('buildInfo carries the commit sha, "local" without one', () => {
  expect(buildInfo('0.1.5', 'abc123')).toEqual({ version: '0.1.5', sha: 'abc123' });
  expect(buildInfo('0.1.5', undefined)).toEqual({ version: '0.1.5', sha: 'local' });
  expect(buildInfo('0.1.5', '')).toEqual({ version: '0.1.5', sha: 'local' });
});

test('writeBuildInfo writes version.json with the package version', () => {
  const dist = mkdtempSync(join(tmpdir(), 'accounts-version-json-'));
  try {
    const root = join(__dirname, '..', '..');
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
    const info = writeBuildInfo(dist, root);
    expect(info.version).toBe(pkg.version);
    const file = JSON.parse(readFileSync(join(dist, 'version.json'), 'utf8')) as { version: string; sha: string };
    expect(file).toEqual(info);
    expect(typeof file.sha).toBe('string');
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});
