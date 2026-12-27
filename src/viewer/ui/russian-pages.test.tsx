/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, setSystemTime, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { demoBook } from '../../shared/fixtures/demo-book';

const TODAY = '2026-12-18';
beforeAll(() => {
  setSystemTime(new Date(`${TODAY}T15:00:00Z`));
  GlobalRegistrator.register({ url: 'http://localhost:1237/', width: 1200, height: 1000 });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = (async () => { throw new Error('offline'); }) as unknown as typeof fetch; // happy-dom puts its own over the one of test/no-network
  (Element.prototype as unknown as { animate?: unknown }).animate = undefined;
});
// the stores and the language are shared by every test file: put back also after a failure
let back: () => Promise<void> = async () => undefined;
const realFetch = globalThis.fetch;
afterAll(async () => { await back(); await GlobalRegistrator.unregister(); globalThis.fetch = realFetch; setSystemTime(); });

const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description', 'aria-valuetext', 'aria-roledescription'];
function words(from: Node = document.body): string[] {
  const out: string[] = [];
  const walk = (n: Node): void => {
    if (n.nodeType === 3) { const v = (n.textContent ?? '').trim(); if (v) out.push(v); return; }
    const el = n as Element;
    if (/^(SCRIPT|STYLE|IFRAME)$/i.test(el.tagName ?? '')) return;
    ATTRS.forEach((a) => { const v = el.getAttribute?.(a); if (v) out.push(v); });
    n.childNodes.forEach(walk);
  };
  walk(from);
  return out;
}

// names, tickers, terms and examples that are the same in Russian; what the sites and the made-up book say as they say it
const SAME = new RegExp(`https?:\\S+|"[^"]*"|#\\S+|\\w+(?:[._]\\w+)+|\\b(?:${[
  // sites, programs, their windows and buttons
  'mykplan', 'accounts', 'daggerok', 'localhost', 'compounders-scores', "Google hasn't verified this app", 'Google[\\w ]*', 'OAuth[\\w ]*', 'authorized JavaScript origin', 'origin', 'fidelity_\\*', 'api', 'Sector, Ex-date', 'Dist\\. yield', 'Web application', 'Client ID', 'User ID',
  'Allow User Scripts', 'Test users', 'Fidelity Positions', 'Closed positions', 'Tax Info', 'Fully Paid Lending', 'Equity Summary Score', 'Very bullish', 'Very bearish',
  // terms and kinds as the owner and the sites write them, with the Russian words beside them
  'Modified Dietz', 'SEC yield', 'Social Security', 'wash sale', 'expense ratio', 'distribution yield', 'covered-call', 'dist. rate', 'dist.', 'Schedule K-1', 'Min DGR', 'Adjusted CB',
  'AVG cost basis', 'avg cost', 'free float', 'days to cover', 'return of capital', 'short interest', 'core', 'x sqrt', 'Mutual fund', 'Large Blend', 'Health Care', 'Real Estate', 'Federal Income Tax',
  // what is typed into a filter
  'apple', 'pie', 'pear', 'app', 'and', 'or', 'today', 'yesterday', 'monthly', 'quarterly', 'semi-annually', 'annually', 'energy', 'tech', 'spy', 'chow', 'xirr', 'twr', 'cash', 'bid', 'yield', 'qualified', 'tax', 'fidelity',
  // the made-up book, a type of ADP as it names it, a site's own sentence on the notifications map
  'Demo[\\w ]*', 'abc1234', 'Semi Annually', 'Contribution - [\\w -]+', 'Administrative Fee', 'Rollover In', 'We are experiencing technical difficulties', 'The service is currently unavailable',
].join('|')})(?!\\w)`, 'g');
/** English words of a text of a Russian page: a word in small letters, or two words side by side */
const english = (w: string): string[] => (w.replace(SAME, ' ').match(/[A-Za-z][A-Za-z'’]*(?: [A-Za-z'’]+)*/g) ?? []).filter((x) => /\b[a-z]{3,}\b/.test(x) || /[a-z]{2,} [A-Za-z]/.test(x));

/** every page, then the panels and the enlarged cards over it: the button to press and the one that closes it */
const PANELS = ['Настройки', 'Скринеры: готовые фильтры и отборы бумаг', 'Гайд и справочник столбцов'];

test('every page and panel follows the language: switched live nothing stays of the other one, and no English is left', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { App } = await import('./App');
  const data = await import('../app/data');
  const { setLang } = await import('../app/i18n');
  const { PAGES } = await import('../app/pages');
  const { REFERENCE_HASH } = await import('../app/route');
  await (await import('./lazyPages')).loadPages();
  const { prefs } = await import('../app/prefs');
  const { fundWindow, held } = await import('../app/fund-window');
  const { guideState } = await import('../app/guide');
  const feeds = await Promise.all([
    import('../app/annual-feed').then((m) => m.ANNUAL.store), import('../app/compounders-feed').then((m) => m.COMPOUNDERS.store), import('../app/criteria-feed').then((m) => m.CRITERIA.store),
    import('../app/dps-feed').then((m) => m.DPS.store), import('../app/look-through-feed').then((m) => m.LOOK.store), import('../app/rating-feed').then((m) => m.RATING.store), import('../app/quality-feed').then((m) => m.QUALITY.store),
  ]) as Array<{ get: () => unknown; set: (v: never) => void }>;
  const stores = [...feeds, data.dataset, data.transactions, data.adpHistory, data.workforce, data.closes, data.realized, prefs, held, fundWindow, guideState] as Array<{ get: () => unknown; set: (v: never) => void }>;
  const before = stores.map((x) => x.get());
  back = async () => { await setLang('en'); stores.forEach((x, i) => x.set(before[i] as never)); localStorage.clear(); };
  feeds.forEach((x) => x.set(null as never)); // what another test file left in a feed or the ticker window is not drawn here
  fundWindow.set({ p: null, open: false, origin: null });
  prefs.set({ ...prefs.get(), fundamentalsOpen: '' }); // a window another test file left saved is not opened again here
  const book = demoBook(TODAY);
  data.dataset.set({ ds: book.dataset, source: 'sheets', error: null });
  data.transactions.set(book.transactions); data.adpHistory.set(book.adp); data.workforce.set(book.workforce); data.closes.set(book.closes); data.realized.set(book.realized);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const seen = new Map<string, string>();
  const stale: string[] = [];
  await act(async () => root.render(<App />));
  const settle = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
  const note = (where: string) => words().forEach((w) => { if (!seen.has(w)) seen.set(w, where); });
  const press = async (b: Element | null | undefined, ms?: number) => { if (b) { await act(async () => { (b as HTMLElement).click(); }); await settle(ms); } return !!b; };
  const labelled = (label: string) => Array.from(document.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label);
  for (const h of [...PAGES.map((p) => `#${p}/all`), '#summary/adp', '#activity/adp', ...Object.values(REFERENCE_HASH), '#sitemap', '#notices']) {
    await act(async () => { await setLang('en'); location.hash = h; window.dispatchEvent(new Event('hashchange')); });
    await settle();
    await act(async () => { await setLang('ru'); });
    await settle();
    const live = words();
    // ☁️ and 🚀 come 1.5 s after the start (App `settled`): a slow run has them in the live app and not in the fresh one
    const late = new Set(Array.from(document.querySelectorAll('[data-google], [data-get-started-button]')).flatMap((b) => words(b)));
    late.forEach((w) => { if (!seen.has(w)) seen.set(w, h); });
    await act(async () => root.render(<App key={`f${h}`} />));
    await settle();
    const fresh = new Set(words());
    live.filter((w) => !fresh.has(w) && !late.has(w)).forEach((w) => stale.push(`${h}: ${w}`));
    note(h);
    // the enlarged view of each card and the column window, each closed with Esc
    const more = h[0] === '#' ? Array.from(document.querySelectorAll('main [data-expand], main button[aria-label^="Колонки"]')).slice(0, 14) : [];
    for (const b of more) {
      if (!b.isConnected) continue;
      await press(b, 5);
      note(`${h} ⤢`);
      await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
      await settle(5);
    }
  }
  const missing: string[] = [];
  // the window of a ticker stays open under the panels
  await act(async () => { location.hash = '#positions/all'; window.dispatchEvent(new Event('hashchange')); });
  await settle();
  await act(async () => { fundWindow.set({ p: Array.from(held.get().values())[0]!, open: true, origin: null, key: 1 }); });
  await settle();
  note('ticker');
  for (const p of PANELS) { if (!(await press(labelled(p)))) missing.push(p); note(p); }
  await act(async () => root.unmount());
  expect(missing).toEqual([]);
  expect(stale).toEqual([]);
  expect(Array.from(seen).filter(([w]) => english(w).length).map(([w, h]) => `${h}: ${english(w).join(' | ')} <- ${w.slice(0, 160)}`)).toEqual([]);
}, 120000);
