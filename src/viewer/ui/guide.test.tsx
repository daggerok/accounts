/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Guide (owner 2026-12-04: "similarly to Stocks or investments we must add a guide for fundamentals ... and we will
// be doing the same everywhere"; pattern in-app-guide): 📖 opens a modal window with "How it works" and the column
// reference, one search finds in both, ✕, Esc and a press on the dim page close it and the focus goes back to 📖, the
// words follow the language
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

// the window simply appears and goes: happy-dom's animations would be cancelled after the test (ui/Zoom.tsx)
let animate: unknown;
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const proto = Element.prototype as unknown as { animate?: unknown };
  animate = proto.animate;
  proto.animate = undefined;
});
afterAll(() => {
  (Element.prototype as unknown as { animate?: unknown }).animate = animate;
  GlobalRegistrator.unregister();
});

let unmount: (() => Promise<void>) | null = null;
afterEach(async () => {
  await unmount?.();
  unmount = null;
  // only the language key this test sets, never clear(): one origin for every app (rules/shared-origin-storage.md)
  localStorage.removeItem('accounts.lang');
  (await import('../app/i18n')).lang.set('en');
  // the Guide's state lives in a store of the app (app/guide.ts): each test starts with it closed and empty
  (await import('../app/guide')).guideState.set({ open: false, query: '', target: '', jump: 0 });
});

const open = async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { App } = await import('./App');
  // no popup of another test file: a popup takes the first Esc (ui/Notices.tsx), the Esc below must reach the Guide
  (await import('../app/data')).notices.set([]);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await (await import('./lazyPages')).loadPages(); // the pages are chunks of their own (review PERF1)
  await act(async () => root.render(<App />));
  unmount = () => act(async () => root.unmount());
};
// the Russian lines are a chunk of their own (review PERF1): a press waits until they came and drew
const press = async (el: Element | null | undefined) => {
  const { act } = await import('react');
  await act(async () => (el as HTMLElement).click());
  await act(async () => {
    await (await import('../app/i18n')).loadRu();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  });
};
const button = () => document.querySelector<HTMLButtonElement>('[data-guide-button]')!;
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Guide"], [role="dialog"][aria-label="Гайд"]');
const topics = () => Array.from(document.querySelectorAll('[data-guide-topic]')).map((el) => el.getAttribute('data-guide-topic') ?? '');
const columns = () => Array.from(document.querySelectorAll('[data-guide-column]')).map((el) => el.getAttribute('data-guide-column') ?? '');
const search = async (text: string) => {
  const { act } = await import('react');
  const input = document.querySelector<HTMLInputElement>('[data-guide-search]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

test('📖 sits right before ⚙️ (owner 2026-12-05) and opens the Guide: the topics, then every column of the tables', async () => {
  await open();
  const nav = Array.from(document.querySelectorAll('#nav-buttons button'));
  const at = nav.indexOf(button());
  expect(nav[at + 1]!.getAttribute('data-panel-button')).toBe('settings');
  expect(nav[at + 2]!.hasAttribute('data-lang-button')).toBe(true);
  expect(dialog()).toBeNull();
  expect(button().getAttribute('aria-expanded')).toBe('false');
  await press(button());
  expect(dialog()).not.toBeNull();
  expect(button().getAttribute('aria-expanded')).toBe('true');
  expect(topics()).toEqual(['about', 'setup', 'fresh', 'strip', 'pages', 'summary', 'positions', 'tables', 'screens', 'screens-howto', 'categories', 'closed', 'activity', 'dividends', 'calendar', 'growth', 'quality', 'dip', 'defunds', 'rating', 'metrics', 'reports', 'taxes', 'adp', 'settings', 'advice']);
  // the reference is the tables' own definitions: Positions by the groups of its columns window, Activity, ADP Activity
  const { COLUMNS } = await import('./position-cols');
  const { COLS: activity } = await import('./Activity');
  const { COLS: adp } = await import('./AdpHistoryTable');
  const keys = columns();
  expect(keys.filter((k) => k.startsWith('positions:')).sort()).toEqual(COLUMNS().map((c) => `positions:${c.key}`).sort());
  expect(keys.filter((k) => !k.startsWith('positions:'))).toEqual([...activity([]).map((c) => `activity:${c.key}`), ...adp([]).map((c) => `adpActivity:${c.key}`)]);
  // named by the pages of the scope tree (no source prefix); the two tables of Activity by their source
  expect(document.querySelector('[data-guide-group="positions-1"] h4')!.textContent).toBe('Positions: Our DRIP 8');
  expect(document.querySelector('[data-guide-group="activity"] h4')!.textContent).toStartWith('Income: Fidelity');
  expect(document.querySelector('[data-guide-group="adpActivity"] h4')!.textContent).toStartWith('Activity: ADP 401k');
  // the full name and the hint the table shows on its header
  expect(document.querySelector('[data-guide-column="positions:estAnnualIncome"]')!.textContent).toStartWith("Est. incomeEst. annual income: Fidelity's estimate");
  expect(document.querySelector('[data-guide-column="adpActivity:price"]')!.textContent).toBe('PriceThe price of one unit that day');
  // every column says what it shows (owner 2026-12-09: "How for example I can know what is SEC yield?")
  expect(document.querySelectorAll('[data-guide-column]:not(:has(dd))').length).toBe(0);
});

test('one search finds in the topics and the columns; nothing found says so', async () => {
  await open();
  await press(button());
  await search('DRIP min');
  // words are found inside words: the hints of the plain DRIP columns say "minus", the Positions topic names the DRIP columns and Min DGR 5Y
  expect(topics()).toEqual(['positions']);
  expect(columns()).toEqual(['positions:dripMinUsd', 'positions:dripMinAdjUsd', 'positions:dripMin', 'positions:dripMinAdj', 'positions:dripUsd', 'positions:dripAdjUsd', 'positions:drip', 'positions:dripAdj']);
  await search('paycheck');
  expect(topics()).toEqual(['taxes']); // the periods of the pay card
  expect(columns()).toEqual(['adpActivity:payDate']);
  await search('zzzz');
  expect(document.querySelector('[data-guide-empty]')!.textContent).toBe('Nothing found');
  // the screens topic (plan composable-screener, step 1) explains "no data"
  await search('no data');
  expect(topics()).toContain('screens');
  // the step by step how-to is found by its own words and reads in order (1. ... 11.)
  await search('chowder');
  expect(topics()).toContain('screens-howto');
  const howto = Array.from(document.querySelectorAll('[data-guide-topic="screens-howto"] p')).map((p) => p.textContent ?? '');
  expect(howto.length).toBe(11);
  howto.forEach((line, i) => expect(line.startsWith(`${i + 1}. `)).toBe(true));
  await search('');
  expect(topics().length).toBe(26);
});

test('"yield" finds Dist. rate, SEC yield and Dist. yield %; "sec yie" finds SEC yield by its words (owner 2026-12-09)', async () => {
  await open();
  await press(button());
  await search('yield');
  expect(columns()).toEqual(expect.arrayContaining(['positions:distRate', 'positions:secYield', 'positions:secYieldDate', 'activity:distYield']));
  await search('sec yie');
  expect(columns()).toEqual(expect.arrayContaining(['positions:secYield', 'positions:secYieldDate', 'positions:distRate']));
  expect(columns()).not.toContain('positions:quantity');
});

test('the search finds by the English and the Russian words in either language, ё or е (owner 2026-12-09)', async () => {
  await open();
  await press(button());
  // a Russian word in the English page
  await search('доходность');
  expect(columns()).toEqual(expect.arrayContaining(['positions:secYield', 'positions:distRate']));
  await search('ставка выплат');
  expect(columns()).toContain('positions:distRate');
  // an English word in the Russian page
  await press(document.querySelector('[data-lang-button]'));
  await search('yield');
  expect(columns()).toEqual(expect.arrayContaining(['positions:secYield', 'positions:distRate', 'activity:distYield']));
  await search('covered-call');
  expect(columns()).toEqual(expect.arrayContaining(['positions:secYield', 'positions:distRate']));
  // ё and е are one letter for the search: «расчёт» is written with ё in the topics
  await search('отчет');
  const withE = columns();
  await search('отчёт');
  expect(columns()).toEqual(withE);
  expect(withE).toContain('positions:earningsDate');
});

test('✕, Esc and a press on the dim page close it; the focus goes back to 📖', async () => {
  await open();
  const { act } = await import('react');
  for (const close of ['x', 'esc', 'backdrop'] as const) {
    button().focus();
    await press(button());
    expect(dialog()).not.toBeNull();
    if (close === 'x') await press(dialog()!.querySelector('button[aria-label="Close"]'));
    else if (close === 'esc') await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    else await press(dialog()!.firstElementChild);
    expect(dialog()).toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button());
  }
});

test('the Guide speaks Russian with the page', async () => {
  await open();
  await press(document.querySelector('[data-lang-button]'));
  expect(button().title).toBe('Гайд и справочник столбцов');
  await press(button());
  expect(dialog()!.querySelector('h3')!.textContent).toBe('Как это работает');
  expect(document.querySelector('[data-guide-topic="advice"] h4')!.textContent).toBe('Не инвестиционный совет');
  expect(document.querySelector('[data-guide-group="positions-1"] h4')!.textContent).toStartWith('Позиции: Наши DRIP');
  await press(document.querySelector('[data-lang-button]'));
  expect(dialog()!.querySelector('h3')!.textContent).toBe('How it works');
});

test('the topics speak of the pages of the scope tree; the pages of before only as the reference copies of the site map', async () => {
  const { guideTopics } = await import('./guide-words');
  const all = guideTopics();
  expect(all.map((x) => x.title)).toEqual(['What this app is', 'Get started', 'Fresh numbers: 👀 and a reload', 'Accounts in the navbar', 'Pages', 'Summary and the big view', 'Positions', 'Sort and filter any table', 'Screens: 🔍 Screeners & Filters', 'Screeners: from zero to your own rule', 'Categories', 'Closed', 'Income', 'Dividends analytics', 'Dividend calendar', 'Growth analytics', 'Quality', 'Find the Dip', 'Defunds', 'Top dividend stocks', 'Metrics', 'Watchlists', 'Taxes', 'ADP 401k', 'Settings, language, theme', 'Not investment advice']);
  // the Positions topic starts with the block line, then the head card line (owner 2026-12-16)
  const positions = all.find((x) => x.id === 'positions')!.body;
  expect(positions.length).toBe(12);
  expect(positions[1]!.startsWith('The card on top has Funds and Stocks')).toBe(true);
  // the old page names (Fidelity Summary ... ADP Activity) only in the one line about the reference copies
  const old = /\b(Fidelity (Summary|Positions|Activity|Reports|Taxes)|ADP (Summary|Activity))\b/;
  const lines = all.flatMap((x) => [x.title, ...x.body]).filter((l) => old.test(l));
  expect(lines.length).toBe(1);
  expect(lines[0]).toContain('reference copies');
  // the tree, the Work leaf, the address with its scope, the site map and the notifications map are told
  const text = all.flatMap((x) => x.body).join(' ');
  ['Work (the ADP Workforce pay)', '#summary/all', 'site map', 'notifications map', 'money sources', 'Combined | Separate'].forEach((w) => expect(text).toContain(w));
});
