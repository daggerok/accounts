/// <reference lib="esnext" />
// Is it the source? (owner 2026-12-04: "if its not our app, then we must show not red error but orange warning", "so if
// problem is on the source and we know that, we should show warnings like a temporary issue", "i mean without ai detect
// it but app itself"). The script tells it by itself, from two signs only, so a red notice still means our side:
// - the site's own outage banner on the page (Fidelity 2026-12-04 on Positions: "Positions for some accounts are
//   currently unavailable. We are urgently working to restore service.")
// - an answer that failed on the site's side or on the way: HTTP 5xx or 429, a timeout, no network

// the words outage banners use; specific enough never to match a security name or a column
const OUTAGE = [/currently unavailable/i, /working to restore/i, /temporarily unavailable/i, /technical difficult/i, /experiencing (an? )?(issue|problem|outage|delay)/i];

/** the sentence of the site's own outage banner in this page text, at most 160 characters, or null */
export function outageText(text: string): string | null {
  const sentences = text.split(/\n+/).flatMap((l) => l.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/));
  const hit = sentences.find((s) => OUTAGE.some((re) => re.test(s)));
  return hit ? hit.trim().slice(0, 160) : null;
}

/** an error of a read that failed on the site's side or on the way, not in our code */
export function sourceSide(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /\b(5\d\d|429)\b/.test(msg) || /timed? ?out|timeout|network ?error|failed to fetch|load failed|AbortError/i.test(msg);
}
