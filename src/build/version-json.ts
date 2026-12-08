/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// dist/version.json: which build is live (review OPS4, 2026-12-08). The package version alone does not change on a
// viewer-only deploy, so the commit sha tells the builds apart; the deploy job reads this file from the live site
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const VERSION_FILE = 'version.json';

export type BuildInfo = { version: string; sha: string };

export function buildInfo(version: string, sha: string | undefined): BuildInfo {
  return { version, sha: sha || 'local' };
}

export function writeBuildInfo(dist: string, root: string): BuildInfo {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  const info = buildInfo(version, process.env.GITHUB_SHA);
  writeFileSync(join(dist, VERSION_FILE), `${JSON.stringify(info)}\n`);
  return info;
}
