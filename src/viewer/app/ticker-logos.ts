/// <reference lib="esnext" />
// Company logos of the tickers (plan ticker-logos): `api/stocks/logos/index.json` of the Stocks app, on the origin
// https://daggerok.github.io (CSP img-src and connect-src 'self'). The index is read at most once a day and kept in the
// viewer's IndexedDB database `accounts`; the images use the browser HTTP cache. No index or no row: nothing is drawn
import { createStore, type Store } from '../../shared/store';
import { stocksTicker } from '../../shared/ticker-forms';
import { cacheGet, cacheSet } from './cache';
import { STOCKS_URL } from './fundamentals';
import { FEED_RETRY_MS, getJson, type Fetcher } from './feeds';

export const LOGOS_URL = `${STOCKS_URL}api/stocks/logos/`;
export const LOGOS_INDEX_URL = `${LOGOS_URL}index.json`;
/** authors and licences of the CC BY and CC BY-SA logos, written by the Stocks data run */
export const LOGOS_CREDITS_URL = `${LOGOS_URL}credits.html`;
/** the key inside the IndexedDB database `accounts` */
export const LOGOS_CACHE_KEY = 'ticker-logos';
export const LOGOS_CACHE_V = 1;
export const LOGOS_GAP_MS = 24 * 60 * 60 * 1000;
export const LOGO_MAX_W = 48;
export const LOGO_MAX_H = 20;
/** a logo whose box would be thinner than this is unreadable: not drawn */
export const LOGO_MIN_SIDE = 7;
/** the same beside small text (a calendar tile, 10 px), where the logo is drawn at three quarters: 10 is 7 px there */
export const LOGO_MIN_SIDE_SMALL = 10;

export interface Logo { file: string; width: number; height: number }
export interface LogosState { loadedAt: number; generatedAt: string; logos: Record<string, Logo> }

const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,15}$/;
const FILE = /^[A-Z0-9][A-Z0-9.-]{0,15}\.(png|jpg)$/;
const isSide = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 512;
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** one row through the checks of the published contract; null when the ticker, the file or a side is not one */
function logoRow(ticker: unknown, file: unknown, width: unknown, height: unknown): [string, Logo] | null {
  if (typeof ticker !== 'string' || !TICKER.test(ticker) || typeof file !== 'string' || !FILE.test(file) || !isSide(width) || !isSide(height)) return null;
  return [ticker, { file, width, height }];
}

export function parseLogos(json: unknown): { generatedAt: string; logos: Record<string, Logo> } | null {
  if (!isObject(json) || json.schemaVersion !== 1 || !Array.isArray(json.fields) || !Array.isArray(json.rows)) return null;
  const fields: unknown[] = json.fields;
  const at = ['ticker', 'file', 'width', 'height'].map((name) => fields.indexOf(name));
  if (at.some((i) => i < 0)) return null;
  const logos: Record<string, Logo> = {};
  (json.rows as unknown[]).forEach((row) => {
    if (!Array.isArray(row)) return;
    const [ticker, file, width, height] = at.map((i) => row[i] as unknown);
    const found = logoRow(ticker, file, width, height);
    if (found) logos[found[0]] = found[1];
  });
  return { generatedAt: typeof json.generatedAt === 'string' ? json.generatedAt : '', logos };
}

export const logoUrl = (file: string): string => `${LOGOS_URL}${encodeURIComponent(file)}`;

/** the size a logo is drawn at: never larger than the file or than 48 x 20; null when a side would be unreadable */
export function logoBox(width: number, height: number, least = LOGO_MIN_SIDE): { width: number; height: number } | null {
  const sides = [width, height];
  if (sides.some((s) => !Number.isFinite(s) || s <= 0)) return null;
  const scale = Math.min(1, LOGO_MAX_H / height, LOGO_MAX_W / width);
  const box = { width: Math.round(width * scale), height: Math.round(height * scale) };
  return box.width < least || box.height < least ? null : box;
}

/** the text size the 48 x 20 box is made for (text-sm) */
const LOGO_TEXT_PX = 14;
/** the drawn size in the em of the text the logo follows: 48 x 20 at most beside 14 px text, smaller beside smaller text */
export const logoEm = (box: { width: number; height: number }): { width: string; height: string } => {
  const em = (px: number): string => `${Math.round((px / LOGO_TEXT_PX) * 1000) / 1000}em`;
  return { width: em(box.width), height: em(box.height) };
};

export function logoOf(state: LogosState | null, symbol: string): Logo | null {
  if (!state || !symbol) return null;
  const ticker = stocksTicker(symbol);
  return Object.prototype.hasOwnProperty.call(state.logos, ticker) ? state.logos[ticker]! : null;
}

export function logosDue(state: Pick<LogosState, 'loadedAt'> | null, now: number): boolean {
  if (!state) return true;
  return now - state.loadedAt >= LOGOS_GAP_MS || state.loadedAt > now;
}

/** reads the index; a missing or broken one keeps the earlier logos and is asked again in 10 minutes */
export async function loadLogos(fetcher: Fetcher, now: number, prev: LogosState | null): Promise<LogosState> {
  const parsed = parseLogos(await getJson(LOGOS_INDEX_URL, fetcher));
  if (parsed) return { loadedAt: now, ...parsed };
  return { loadedAt: now - LOGOS_GAP_MS + FEED_RETRY_MS, generatedAt: prev?.generatedAt ?? '', logos: prev?.logos ?? {} };
}

export const logosToJson = (s: LogosState): string => JSON.stringify({ v: LOGOS_CACHE_V, ...s });
export function logosFromJson(text: string | null): LogosState | null {
  try {
    const d = JSON.parse(text ?? '') as unknown;
    if (!isObject(d) || d.v !== LOGOS_CACHE_V || typeof d.loadedAt !== 'number' || !Number.isFinite(d.loadedAt)) return null;
    const logos: Record<string, Logo> = {};
    if (isObject(d.logos)) {
      Object.entries(d.logos).forEach(([ticker, logo]) => {
        const found = isObject(logo) ? logoRow(ticker, logo.file, logo.width, logo.height) : null;
        if (found) logos[found[0]] = found[1];
      });
    }
    return { loadedAt: d.loadedAt, generatedAt: typeof d.generatedAt === 'string' ? d.generatedAt : '', logos };
  } catch {
    return null;
  }
}

/** the live state, the shape of the criteria feed (app/criteria-feed.ts): a store, filled from the cache once a page, then by a load when due */
export interface LogosFeed { store: Store<LogosState | null>; restore: () => Promise<void>; ensure: (fetcher?: Fetcher, now?: number) => Promise<void> }
export function createLogosFeed(): LogosFeed {
  const store = createStore<LogosState | null>(null);
  let restoring: Promise<void> | null = null;
  const restore = (): Promise<void> => {
    if (!restoring) restoring = cacheGet(LOGOS_CACHE_KEY).then((raw) => { const s = logosFromJson(raw); if (s && !store.get()) store.set(s); }, () => undefined);
    return restoring;
  };
  let loading: Promise<void> | null = null;
  const ensure = async (fetcher: Fetcher = (i, init) => fetch(i, init), now: number = Date.now()): Promise<void> => {
    await restore();
    if (loading || !logosDue(store.get(), now)) return loading ?? undefined;
    loading = loadLogos(fetcher, now, store.get()).then((s) => {
      console.info(`accounts feeds: ticker logos ${Object.keys(s.logos).length}`);
      store.set(s);
      void cacheSet(LOGOS_CACHE_KEY, logosToJson(s));
    }).finally(() => { loading = null; });
    return loading;
  };
  return { store, restore, ensure };
}
export const LOGOS = createLogosFeed();
