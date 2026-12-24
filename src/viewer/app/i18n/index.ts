/// <reference lib="esnext" />
// English and Russian (the mykplan-adp way, pattern i18n-en-ru): the key IS the English text, so English needs no
// dictionary and a missing Russian line falls back to English. A flag button switches, the choice is remembered.
// Placeholders: t('{n} positions', { n }). Keys must be plain literals: i18n.test.ts checks every t('...') in src
import { createStore } from '../../../shared/store';
import { sayMessage, type Messages } from '../../../shared/messages';

// The Russian dictionary is a fifth of the whole app (review PERF1, 2026-12-08), so it is a chunk of its own: an English
// session never loads it. main.tsx waits for it before the first draw when the saved language is Russian, and setLang
// loads it before it switches, so no English line flashes; t() stays synchronous
let RU: Readonly<Record<string, string>> | null = null;
let MESSAGES: Messages | null = null;
let loading: Promise<void> | null = null;
/** the Russian lines, loaded once; later calls get the same promise */
export function loadRu(): Promise<void> {
  if (RU) return Promise.resolve();
  if (!loading) loading = import('./ru').then((m) => { RU = m.RU; MESSAGES = m.MESSAGES_RU; }, (e: unknown) => { loading = null; throw e; });
  return loading;
}

export type Lang = 'en' | 'ru';
export const LANG_FLAGS: Record<Lang, string> = { en: '🇺🇸', ru: '🇷🇺' };
const KEY = 'accounts.lang';

const read = (): Lang => {
  try { return globalThis.localStorage?.getItem(KEY) === 'ru' ? 'ru' : 'en'; } catch { return 'en'; }
};

export const lang = createStore<Lang>(read());

/** the saved language, before the first draw: Russian waits for its lines (main.tsx) */
export const langReady = (): Promise<void> => (lang.get() === 'ru' ? loadRu().catch(() => undefined) : Promise.resolve());

/** switch the language; Russian first loads its lines, so the page never shows half of each */
export async function setLang(next: Lang): Promise<void> {
  if (next === 'ru') await loadRu();
  try { globalThis.localStorage?.setItem(KEY, next); } catch { /* private window: this session only */ }
  try { document.documentElement.lang = next; } catch { /* tests */ }
  lang.set(next);
}

/** the Russian plural form of a count: 0 for 1, 21, 101 (выплата), 1 for 2-4, 22-24 (выплаты), 2 for the rest (5, 11-14: выплат) */
export function ruPlural(n: number): 0 | 1 | 2 {
  const a = Math.abs(Math.trunc(n));
  const ten = a % 10;
  const hundred = a % 100;
  if (ten === 1 && hundred !== 11) return 0;
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return 1;
  return 2;
}

// A Russian line may hold its three plural forms split by | ('{n} выплата|{n} выплаты|{n} выплат'): the count in {n}
// picks one. English keys never hold a |
// the language t() speaks while `withLang` runs, else the page's own
let forced: Lang | null = null;

/**
 * Words of the other language without switching the page: the Guide's search finds a column by its English and its Russian
 * words whatever the page shows (owner 2026-12-09). Synchronous; Russian falls back to English until its lines are loaded
 */
export function withLang<T>(l: Lang, fn: () => T): T {
  const before = forced;
  forced = l;
  try { return fn(); } finally { forced = before; }
}

const speaking = (): Lang => forced ?? lang.get();

/** a message made as a finished English line (the script's, an error's: shared/messages) in the language of the page */
export const tMessage = (line: string): string => (speaking() === 'ru' && MESSAGES ? sayMessage(line, MESSAGES) : line);

/** {error} in a text is such a message, so it is said in the language too */
export function t(text: string, params?: Record<string, string | number>): string {
  let out = speaking() === 'ru' ? RU?.[text] ?? text : text;
  if (out.includes('|') && typeof params?.n === 'number') out = out.split('|')[ruPlural(params.n)] ?? out;
  if (params) Object.keys(params).forEach((k) => { out = out.split(`{${k}}`).join(k === 'error' ? tMessage(String(params[k])) : String(params[k])); });
  return out;
}
