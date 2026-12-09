/// <reference lib="esnext" />
// The company name in the Fundamentals window head, after the ticker (owner 2026-12-08: "we want to have "CBOE ↗", then
// "Cboe Global Markets, Inc.", then in a middle "Chart | Fundamentals" options"): the name the Stocks frame tells, else the
// one of the Stocks company file (`meta.json`, read once a ticker when its window first opens), else Fidelity's own
// description (upper case). Nothing while that file is still on its way, so the upper-case name never flashes
import type { Fetcher } from './feeds';
import { STOCKS_URL } from './fundamentals';

const TIMEOUT_MS = 8000;
const MAX = 120;
const TICKER = /^[A-Z0-9.-]{1,12}$/;

/** the Stocks company file of a ticker, which carries its name */
export const companyNameUrl = (ticker: string): string => `${STOCKS_URL}api/stocks/companies/${encodeURIComponent(ticker)}/meta.json`;

/** the `name` of a company file, its spaces tidied, at most 120 characters; '' when there is none */
export function readCompanyName(json: unknown): string {
  const name = json && typeof json === 'object' ? (json as { name?: unknown }).name : undefined;
  return typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX) : '';
}

/** the name to show: the frame's, else the file's, else nothing while the file loads (`undefined`), else Fidelity's */
export function pickCompanyName(p: { frame: string; feed: string | null | undefined; description: string }): string {
  if (p.frame.trim()) return p.frame.trim();
  if (typeof p.feed === 'string' && p.feed) return p.feed;
  if (p.feed === undefined) return '';
  return p.description.trim();
}

// one read a ticker for the whole page; a failure is forgotten, so the next open asks again
const names = new Map<string, Promise<string | null>>();

/** the company name of a ticker from its Stocks file, or null (no such file, no name, a failure, a bad ticker) */
export function loadCompanyName(ticker: string, fetcher: Fetcher = fetch): Promise<string | null> {
  if (!TICKER.test(ticker)) return Promise.resolve(null);
  const known = names.get(ticker);
  if (known) return known;
  const read = (async (): Promise<string | null> => {
    try {
      const res = await fetcher(companyNameUrl(ticker), { signal: AbortSignal.timeout(TIMEOUT_MS) });
      return res.ok ? readCompanyName(await res.json()) || null : null;
    } catch {
      return null;
    }
  })();
  names.set(ticker, read);
  void read.then((name) => { if (name === null) names.delete(ticker); });
  return read;
}
