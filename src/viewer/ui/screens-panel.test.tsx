/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// 🔍 Screens (owner 2026-12-14): the button slides its panel down and up again, Esc and ✕ close it, a press on the
// button itself is its toggle and not a press away
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('🔍 opens and closes the Screens panel', async () => {
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensButton } = await import('./IconButtons');
  const { ScreensPanel } = await import('./ScreensPanel');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { splitTree } = await import('../app/screens');
  // as App draws them: the button on the page (in the scrolling box), the panel under it
  const Both = () => {
    const [open, setOpen] = useState(false);
    return <div data-scroll><ScreensButton open={open} onToggle={() => setOpen(!open)} /><ScreensPanel open={open} onClose={() => setOpen(false)} /></div>;
  };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Both />); });
  const button = () => document.querySelector<HTMLButtonElement>('[data-panel-button="screens"]')!;
  const panel = () => document.getElementById('screens-wrap')!;
  // a press as the browser sends it: pointerdown on the target, a draw, then the click
  const press = async (el: Element) => {
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await act(async () => { (el as HTMLElement).click(); });
  };
  expect(button().getAttribute('aria-expanded')).toBe('false');
  expect(panel().classList.contains('open')).toBe(false);
  await press(button());
  expect(button().getAttribute('aria-expanded')).toBe('true');
  expect(panel().classList.contains('open')).toBe(true);
  expect(button().title).toBe('Hide screens');
  // the head has the title and ✕ only: Funds and Stocks moved to the Positions head card (owner 2026-12-16)
  expect(panel().querySelector('[data-pair="kind"]')).toBeNull();
  expect(panel().querySelector('[data-panel-end]')).toBeNull();
  expect(panel().querySelector('[aria-label="Close"]')).not.toBeNull();
  // 🔍 again closes it (the press on the button is not taken as a press away that would close and reopen it)
  await press(button());
  expect(panel().classList.contains('open')).toBe(false);
  // Esc closes it
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(panel().classList.contains('open')).toBe(false);
  // DRIPs (owner 2026-12-14): one press sets the Positions view and closes the panel
  setPrefs({ tab: 'summary', search: 'x', filters: { beta: '>1' }, sort: { key: 'marketCap', dir: -1 }, hidden: ['dripAdj', 'dripAdjUsd', 'drip', 'dripUsd', 'dividendAmount', 'beta'] });
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await press(document.querySelector('[data-apply="drips"]')!);
  expect(panel().classList.contains('open')).toBe(false);
  const p = prefs.get();
  expect([p.tab, p.search, p.filters, p.sort, p.hidden]).toEqual(['positions', '', { dividendAmount: '>0', dripAdjUsd: '>0' }, { key: 'dripAdjUsd', dir: 1 }, ['drip', 'dripUsd', 'dividendAmount', 'beta']]);
  // the editor (owner 2026-12-14): open the details, change a filter, see Save as and Reset, Save as keeps an own screen, Reset drops the edit
  const type = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  await press(button());
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [aria-expanded]')!.click(); });
  expect(document.querySelector('[data-screen="drips"] [data-save-as]')).toBeNull();
  await type(document.querySelector<HTMLInputElement>('[data-screen="drips"] [data-rule="n2"] input')!, '>5');
  expect(splitTree(prefs.get().screenDrafts.drips!.tree).filters.dripAdjUsd).toBe('>5');
  expect(document.querySelector('[data-screen="drips"] [data-save-as]')).not.toBeNull();
  expect(document.querySelector('[data-apply="drips"]')!.getAttribute('aria-label')).toBe('Apply'); // Positions still shows the old values
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-reset]')!.click(); });
  expect(prefs.get().screenDrafts).toEqual({});
  await type(document.querySelector<HTMLInputElement>('[data-screen="drips"] [data-rule="n2"] input')!, '>5');
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-save-as]')!.click(); });
  await type(document.querySelector<HTMLInputElement>('[aria-label="Screen name"]')!, 'Big DRIPs');
  await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('[data-screen="drips"] [data-screen-actions] button')).find((b) => b.textContent === 'Save')!.click(); });
  expect(prefs.get().screensOwn.map((o) => [o.id, o.name, splitTree(o.def.tree).filters.dripAdjUsd])).toEqual([['own-1', 'Big DRIPs', '>5']]);
  expect(prefs.get().screenDrafts).toEqual({}); // the edit left DRIPs, which is as in code again
  expect(document.querySelector('[data-screen="own-1"]')).not.toBeNull();
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [aria-expanded]')!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [data-delete]')!.click(); });
  expect(prefs.get().screensOwn).toEqual([]);
  setPrefs({ tab: 'summary', search: '', filters: {}, hidden: [], screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

// ---- screens as trees (plan composable-screener, step 1); every symbol and number is made up ----

const setup = async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensPanel } = await import('./ScreensPanel');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<ScreensPanel open onClose={() => {}} />); });
  const press = async (el: Element) => {
    await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await act(async () => { (el as HTMLElement).click(); });
  };
  const expand = async (id: string) => { await act(async () => { document.querySelector<HTMLButtonElement>(`[data-screen="${id}"] [aria-expanded]`)!.click(); }); };
  return { act, root, press, expand };
};

test('No Dividends Trap: the dividend goes to the header filter, the negated named rules to screenTree; its row shows the formula, no filter rows', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  const { columnLabel } = await import('./position-cols');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, positionsOf: 'all', screensOwn: [], screenDrafts: {} });
  const { act, root, press, expand } = await setup();
  await expand('no-trap');
  const row = document.querySelector('[data-screen="no-trap"]')!;
  expect(row.querySelector('[data-formula]')!.textContent).toBe(`${columnLabel('dividendAmount')} >0 AND !Dividends Trap AND !Fundamental dividend trap AND !K-1 partnership`);
  expect(row.querySelector('[data-filter]')).toBeNull();
  expect(row.querySelector('[data-matches]')!.textContent).toBe('Matches: open Positions to count');
  await press(document.querySelector('[data-apply="no-trap"]')!);
  expect(prefs.get().filters).toEqual({ dividendAmount: '>0' });
  expect(prefs.get().screenTree).not.toBeNull();
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

test('the screener keeps no kind: applying a screen leaves the Funds and Stocks of the Positions head card as they are', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, positionsOf: 'stock', screensOwn: [], screenDrafts: {} });
  const { act, root, press } = await setup();
  await press(document.querySelector('[data-apply="drips"]')!);
  expect(prefs.get().positionsOf).toBe('stock');
  expect('screenKind' in prefs.get()).toBe(false);
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], positionsOf: 'all', screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

test('the counter of a screen follows the Funds and Stocks of the Positions head card at once', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  const { screenUniverse } = await import('../app/screen-universe');
  const { columnRule } = await import('../app/screen-predicates');
  const { positionColumn } = await import('../app/position-columns');
  const { columnTypes } = await import('../../shared/typed-columns');
  type Position = import('../../shared/model').Position;
  const P = (symbol: string, securityType: string, dividendAmount: number, distRate: number): Position =>
    ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 100, securityType, fields: { dividend_amount: dividendAmount }, distRate });
  const rows = [P('S1', 'Equity', 1, 9), P('S2', 'Equity', 1, 3), P('S3', 'Equity', 0, 9), P('S4', 'Equity', 0, 3), P('F1', 'Exchange Traded', 1, 9), P('F2', 'Mutual Fund', 0, 3)];
  const typed = ['dividendAmount', 'distRate'].map((k) => positionColumn(k));
  screenUniverse.set({ rows, typed, types: columnTypes(typed, rows, {}).types });
  const tree = { id: 'n0', kind: 'group' as const, combinator: 'OR' as const, children: [columnRule('n1', 'dividendAmount', '>0'), columnRule('n2', 'distRate', '>8')] };
  setPrefs({ positionsOf: 'stock', screensOwn: [{ id: 'own-1', name: 'A', def: { tree, sort: null, show: [] } }], screenDrafts: {} });
  const { act, root, expand } = await setup();
  await expand('own-1');
  const count = () => document.querySelector('[data-screen="own-1"] [data-count]')!.textContent;
  expect(count()).toBe('Matches: 3 / 4');
  await act(async () => { setPrefs({ positionsOf: 'all' }); });
  expect(count()).toBe('Matches: 4 / 6');
  await act(async () => { setPrefs({ positionsOf: 'fund' }); });
  expect(count()).toBe('Matches: 1 / 2');
  expect(prefs.get().screensOwn.length).toBe(1);
  screenUniverse.set(null);
  setPrefs({ positionsOf: 'all', screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

// ---- quick pills and the builder (plan composable-screener, step 2); every symbol and number is made up ----

const reset = async () => {
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], positionsOf: 'all', screenBefore: null, screensOwn: [], screenDrafts: {}, screenPick: [], screenOp: 'AND' });
};

test('the quick pills list the screens; a press applies like the arrow, a second press clears and leaves Funds and Stocks alone', async () => {
  const { QUALITY_SCREENS } = await import('../app/quality-presets');
  const { prefs, setPrefs } = await import('../app/prefs');
  await reset();
  setPrefs({ positionsOf: 'stock' });
  const { act, root, press } = await setup();
  expect(Array.from(document.querySelectorAll('[data-pill]')).map((b) => b.textContent)).toEqual(['DRIPs', 'Dividends Trap', 'No Dividends Trap', 'K-1 in portfolio', 'Quality Dividend Compounders', 'Steady Base & FCF Growth', ...QUALITY_SCREENS.map((s) => s.name),
    'Dividend yield vs SPY', 'Dividend growth 5Y', 'Chowder number', 'FCF covers dividend', 'Low debt', 'ROE average', 'Market cap at least',
    'Meaningful yield', 'Dividend streak', 'Dividend growth rate', 'Safe payout', 'Conservative leverage', 'Interest coverage', 'High ROIC', 'Forward P/E', 'True net buyback', 'Shareholder yield', 'Low beta', '1099 only']);
  // the atoms stand in a row of their own per method, the ready ones in the first row with no caption
  expect(Array.from(document.querySelectorAll('[data-pill-group]')).map((g) => [g.getAttribute('data-pill-group'), g.querySelectorAll('[data-pill]').length])).toEqual([['ready', 6], ['quality', QUALITY_SCREENS.length], ['hamlin', 7], ['bahnsen', 12]]);
  await press(document.querySelector('[data-apply="drips"]')!);
  const viaArrow = prefs.get();
  const keys = (p: typeof viaArrow) => JSON.stringify([p.tab, p.search, p.filters, p.screenTree, p.sort, p.hidden]);
  const arrow = keys(viaArrow);
  await act(async () => { await reset(); setPrefs({ positionsOf: 'stock' }); });
  await press(document.querySelector('[data-pill="drips"]')!);
  expect(keys(prefs.get())).toBe(arrow);
  expect(document.querySelector('[data-pill="drips"]')!.getAttribute('aria-pressed')).toBe('true');
  await press(document.querySelector('[data-pill="drips"]')!);
  expect(prefs.get().filters).toEqual({});
  expect(prefs.get().screenTree).toBeNull();
  expect(prefs.get().positionsOf).toBe('stock');
  await reset();
  await act(async () => root.unmount());
});

test('pills select several screens: a second one joins them with ALL, the switch to ANY gives another view, a press takes one out, Clear Filters clears the pick', async () => {
  const { prefs } = await import('../app/prefs');
  await reset();
  const { act, root, press } = await setup();
  const pill = (id: string) => document.querySelector(`[data-pill="${id}"]`)!;
  const sw = () => document.querySelector('[data-combinator]')!;
  expect(sw().getAttribute('data-combinator')).toBe('off');
  await press(pill('drips'));
  expect(sw().getAttribute('data-combinator')).toBe('off');
  const one = JSON.stringify([prefs.get().filters, prefs.get().screenTree, prefs.get().sort]);
  await press(pill('k1'));
  expect(prefs.get().screenPick).toEqual(['drips', 'k1']);
  expect(pill('drips').getAttribute('aria-pressed')).toBe('true');
  expect(pill('k1').getAttribute('aria-pressed')).toBe('true');
  expect(document.querySelector('[data-apply="k1"]')!.getAttribute('aria-pressed')).toBe('true');
  expect(sw().getAttribute('data-combinator')).toBe('AND');
  expect(prefs.get().screenTree?.combinator).toBe('AND');
  expect(prefs.get().screenTree?.children.length).toBe(2);
  expect(prefs.get().sort.key).toBe('dripAdjUsd');
  await press(sw().querySelector('button')!);
  expect(prefs.get().screenOp).toBe('OR');
  expect(prefs.get().screenTree?.combinator).toBe('OR');
  expect(pill('k1').getAttribute('aria-pressed')).toBe('true');
  // one pressed screen is today's view again
  await press(pill('k1'));
  expect(prefs.get().screenPick).toEqual(['drips']);
  expect(JSON.stringify([prefs.get().filters, prefs.get().screenTree, prefs.get().sort])).toBe(one);
  expect(sw().getAttribute('data-combinator')).toBe('off');
  // ▶ replaces the selection
  await press(pill('trap'));
  expect(prefs.get().screenPick).toEqual(['drips', 'trap']);
  await press(document.querySelector('[data-apply="k1"]')!);
  expect(prefs.get().screenPick).toEqual(['k1']);
  await press(pill('trap'));
  const { clearedView } = await import('../app/screens');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  await act(async () => { setPrefs(clearedView(prefs.get(), DEFAULT_PREFS)); });
  expect(prefs.get().screenPick).toEqual([]);
  expect(prefs.get().screenTree).toBeNull();
  expect(prefs.get().screenOp).toBe('AND');
  await reset();
  await act(async () => root.unmount());
});

const NO_TRAP = ['n1', 'n2', 'n3', 'n4'] as const;

test('a ready screen is tuned like an own one: each remove button writes a draft; it survives a reload; Reset brings the nodes back', async () => {
  const { prefs, setPrefs, loadPrefs } = await import('../app/prefs');
  const { findNode, } = await import('../../shared/filter-tree');
  const { NO_TRAP_DEF, sameDef } = await import('../app/screens');
  for (const id of NO_TRAP) {
    await reset();
    const { act, root, press, expand } = await setup();
    await expand('no-trap');
    const row = document.querySelector('[data-screen="no-trap"]')!;
    expect(row.querySelector('[data-save-as]')).toBeNull();
    const target = row.querySelector(`[data-rule="${id}"], [data-group="${id}"]`)!;
    const button = Array.from(target.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remove this"]'))[0]!;
    await press(button);
    const draft = prefs.get().screenDrafts['no-trap']!;
    expect(findNode(draft.tree, id)).toBeNull();
    expect(sameDef(draft, NO_TRAP_DEF)).toBe(false);
    NO_TRAP.filter((o) => o !== id).forEach((o) => expect(findNode(draft.tree, o)).not.toBeNull());
    expect(row.querySelector('[data-save-as]')).not.toBeNull();
    const reloaded = loadPrefs({ getItem: () => JSON.stringify(prefs.get()) });
    expect(sameDef(reloaded.screenDrafts['no-trap']!, draft)).toBe(true);
    await act(async () => { row.querySelector<HTMLButtonElement>('[data-reset]')!.click(); });
    expect(prefs.get().screenDrafts['no-trap']).toBeUndefined();
    NO_TRAP.forEach((o) => expect(document.querySelector(`[data-screen="no-trap"] [data-rule="${o}"], [data-screen="no-trap"] [data-group="${o}"]`)).not.toBeNull());
    await act(async () => root.unmount());
  }
  setPrefs({ screenDrafts: {} });
});

test('removing the named rules of No Dividends Trap: the arrow and the pill apply the draft; every rule removed lists every security', async () => {
  const { prefs } = await import('../app/prefs');
  await reset();
  const { act, root, press, expand } = await setup();
  await expand('no-trap');
  const row = () => document.querySelector('[data-screen="no-trap"]')!;
  const remove = (id: string) => Array.from(row().querySelectorAll<HTMLButtonElement>(`[data-rule="${id}"] button[aria-label^="Remove this"]`))[0]!;
  await press(remove('n2'));
  await press(remove('n3'));
  await press(remove('n4'));
  await press(document.querySelector('[data-apply="no-trap"]')!);
  expect(prefs.get().filters).toEqual({ dividendAmount: '>0' });
  expect(prefs.get().screenTree).toBeNull();
  await reset();
  await act(async () => root.unmount());
  const second = await setup();
  await second.expand('no-trap');
  await second.press(remove('n2'));
  await second.press(remove('n3'));
  await second.press(remove('n4'));
  await second.press(document.querySelector('[data-pill="no-trap"]')!);
  expect(prefs.get().filters).toEqual({ dividendAmount: '>0' });
  expect(prefs.get().screenTree).toBeNull();
  await reset();
  await second.act(async () => second.root.unmount());
  const third = await setup();
  await third.expand('no-trap');
  await third.press(remove('n1'));
  await third.press(remove('n2'));
  await third.press(remove('n3'));
  await third.press(remove('n4'));
  expect(row().querySelector('[data-formula]')!.textContent).toBe('Every security');
  await reset();
  await third.act(async () => third.root.unmount());
});

test('+ Rule lists the ready rules by group before the columns; a picked ready rule gets its default numbers and draws its parameters', async () => {
  const { prefs } = await import('../app/prefs');
  await reset();
  const { act, root, expand } = await setup();
  await expand('drips');
  const plus = document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-group="n0"] [data-rule-picker] button')!;
  await act(async () => { plus.click(); });
  const menu = document.querySelector('[data-search-menu]')!;
  expect(Array.from(menu.querySelectorAll('[role="group"]')).map((g) => g.getAttribute('aria-label'))).toEqual(['Ready rules', 'Quality rules', 'Dividend rules', 'Price structure', 'Fundamentals', 'Columns']);
  expect(menu.querySelector('[data-value="col:dripAdjUsd"]')).not.toBeNull();
  const input = menu.querySelector<HTMLInputElement>('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'dividend growth');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { menu.querySelector<HTMLElement>('[data-value="rule:dividend_growth"]')!.click(); });
  expect(document.querySelector('[data-search-menu]')).toBeNull();
  const draft = prefs.get().screenDrafts.drips!.tree;
  const added = draft.children[draft.children.length - 1]!;
  expect(added.kind === 'rule' && added.predicateKey === 'dividend_growth' && added.params).toEqual({ minConsecutiveYears: 10 });
  const rule = document.querySelector(`[data-screen="drips"] [data-rule="${added.id}"]`)!;
  expect(rule.querySelector('[data-named-rule="dividend_growth"]')!.getAttribute('title')).toContain('Dividend growth:');
  expect(rule.querySelectorAll('[data-param]').length).toBe(3);
  await reset();
  await act(async () => root.unmount());
});

test('Save as and Reset sit in the same line as Copy share URL and Export, after them; the panel starts under the title', async () => {
  // the actions live inside the share row, in this order
  const src = await Bun.file(new URL('./ScreenEditor.tsx', import.meta.url)).text();
  expect(src.indexOf('<ScreenShareRow')).toBeLessThan(src.indexOf('data-save-as'));
  expect(src).toContain("t('Columns')");
  expect(src).not.toContain('Columns shown');
  // one shared indent: the title row and the panel use the same variable
  const css = await Bun.file(new URL('../index.css', import.meta.url)).text();
  expect(css).toContain('--screen-title-x');
  expect(await Bun.file(new URL('./ScreenEditor.tsx', import.meta.url)).text()).toContain('pl-[var(--screen-title-x)]');
});

test('value inputs are narrow for numbers and moderate for text', async () => {
  const { valueWidth } = await import('./ColumnSelect');
  expect(valueWidth('number')).toContain('w-36');
  expect(valueWidth('string')).toContain('w-56');
});

test('↺ in the head: off with nothing selected, one press takes one or several selected screens out, AND | OR goes grey', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensPanel } = await import('./ScreensPanel');
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ screenPick: [], screenOp: 'AND', filters: {}, search: '' });
  document.body.innerHTML = '<div id="root2"></div>';
  const root = createRoot(document.getElementById('root2')!);
  await act(async () => { root.render(<ScreensPanel open={true} onClose={() => {}} />); });
  const reset = () => document.querySelector<HTMLButtonElement>('[data-screens-reset]')!;
  const pill = (id: string) => document.querySelector<HTMLButtonElement>(`[data-pill="${id}"]`)!;
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const off = () => document.querySelector('[data-combinator]')!.getAttribute('data-combinator') === 'off';
  expect(reset().disabled).toBe(true);
  expect(reset().getAttribute('aria-label')).toBe('Clear the selected screens');
  await click(pill('drips'));
  expect(reset().disabled).toBe(false);
  await click(reset());
  expect(prefs.get().screenPick).toEqual([]);
  expect(reset().disabled).toBe(true);
  await click(pill('drips'));
  await click(pill('k1'));
  await click(pill('trap'));
  expect(prefs.get().screenPick.length).toBe(3);
  expect(off()).toBe(false);
  await click(reset());
  expect(prefs.get().screenPick).toEqual([]);
  expect(off()).toBe(true);
  expect(reset().disabled).toBe(true);
  await act(async () => { root.unmount(); });
});
