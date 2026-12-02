/// <reference lib="esnext" />
// Old script copies in open tabs (owner 2026-12-01: "then we will not be able to update on that site newer version of
// userscript?"): Tampermonkey runs the installed version only in pages loaded after the update, and a Fidelity tab on
// Positions or a mykplan tab can stay open for days. Every page of the script writes its version here when it is the
// newest seen; an older copy that sees a newer one reloads its page, so it runs the new code. A sign-in page never does
// (it would lose the login it is typing: it moves on to the site, which reloads anyway)

export const NEWEST_KEY = 'accounts.newestScript';

/** a > b for versions like 0.1.83 (numbers, part by part); 'dev' and anything else is never newer */
export function newer(a: string, b: string): boolean {
  const parse = (v: string) => (/^\d+(\.\d+)*$/.test(v) ? v.split('.').map(Number) : null);
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/**
 * What a page does with the newest version seen (`seen`) and its own (`mine`): 'write' its own when it is newer (or
 * nothing is written yet), 'reload' when a newer one runs elsewhere and this page may reload and did not already reload
 * for that version (`reloadedFor`, kept in the tab's session: a reload that still loads the old code never loops)
 */
export function versionStep(s: { mine: string; seen: string | null; reloadable: boolean; reloadedFor: string | null }): 'write' | 'reload' | 'none' {
  if (!s.seen || newer(s.mine, s.seen)) return 'write';
  if (newer(s.seen, s.mine) && s.reloadable && s.reloadedFor !== s.seen) return 'reload';
  return 'none';
}
