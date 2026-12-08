/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// After the Pages build (both workflows): a changed userscript must carry a newer `@version` than the one live on Pages
// (review OPS1, 2026-12-08). The viewer offers an update only when the installed version is older, and Tampermonkey
// updates only to a higher number: a changed script with the same or a lower version (a missed bump, a plain
// `git revert`, two PRs bumping to the same number) never reaches the browser. A live script that cannot be fetched is
// a warning, never a failure: the guard must not block a deploy because of the network
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newer } from '../userscript/version-sync';
import { PAGES_URL, USERSCRIPT_FILE } from '../userscript/header';

const VERSION_LINE = /^\/\/ @version .*$/m;

export function versionOf(script: string): string {
  return script.match(/^\/\/ @version\s+(\S+)/m)?.[1] ?? '';
}

/** the whole script except its `// @version` line: what is left must be equal for "the script did not change" */
export function bodyOf(script: string): string {
  return script.replace(VERSION_LINE, '');
}

export type Verdict = { ok: boolean; message: string };

export function verdict(built: string, live: string): Verdict {
  const b = versionOf(built);
  const l = versionOf(live);
  if (bodyOf(built) === bodyOf(live)) return { ok: true, message: `userscript unchanged (live ${l}, built ${b})` };
  if (newer(b, l)) return { ok: true, message: `userscript changed, version ${l} -> ${b}` };
  return {
    ok: false,
    message: `userscript changed but its version is not newer than the live one (live ${l}, built ${b}): bump "version" in package.json, Tampermonkey and the viewer update only to a higher number`,
  };
}

async function main(): Promise<void> {
  const dist = join(__dirname, '..', '..', process.env.DIST ?? 'dist');
  const built = readFileSync(join(dist, USERSCRIPT_FILE), 'utf8');
  let live: string;
  try {
    const res = await fetch(`${PAGES_URL}${USERSCRIPT_FILE}?t=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    live = await res.text();
  } catch (err) {
    console.warn(`version guard skipped: the live script could not be fetched (${String(err)})`);
    return;
  }
  const v = verdict(built, live);
  if (v.ok) console.log(`version guard: ${v.message}`);
  else { console.error(`version guard: ${v.message}`); process.exitCode = 1; }
}

if (require.main === module) main().catch((err: unknown) => { console.error(err); process.exitCode = 1; });
