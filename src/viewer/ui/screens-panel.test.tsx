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

/** the row of a screen, a click on it toggles it; is it ticked */
const row = (id: string) => document.querySelector<HTMLElement>(`[data-pick="${id}"]`)!;
const on = (id: string) => row(id).querySelector<HTMLInputElement>('input')!.checked;
const listed = () => Array.from(document.querySelectorAll('[data-screen]')).map((s) => s.getAttribute('data-screen'));
const chips = () => Array.from(document.querySelectorAll('[data-picked]')).map((s) => s.getAttribute('data-picked'));
const field = () => document.querySelector<HTMLInputElement>('[data-filter-field]')!;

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
  // DRIPs (owner 2026-12-14): one click sets the Positions view, the list stays open, Esc closes it
  setPrefs({ tab: 'summary', search: 'x', filters: { beta: '>1' }, sort: { key: 'marketCap', dir: -1 }, hidden: ['dripAdj', 'dripAdjUsd', 'drip', 'dripUsd', 'dividendAmount', 'beta'] });
  await press(button());
  expect(panel().classList.contains('open')).toBe(true);
  await press(row('drips'));
  expect(panel().classList.contains('open')).toBe(true);
  expect(on('drips')).toBe(true);
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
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
  expect(document.querySelector('[data-screen="drips"] [data-edited]')).not.toBeNull();
  // the edit of a selected screen shows on Positions at once, Reset too
  expect(prefs.get().filters.dripAdjUsd).toBe('>5');
  expect(on('drips')).toBe(true);
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-reset]')!.click(); });
  expect(prefs.get().screenDrafts).toEqual({});
  expect(prefs.get().filters.dripAdjUsd).toBe('>0');
  await type(document.querySelector<HTMLInputElement>('[data-screen="drips"] [data-rule="n2"] input')!, '>5');
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="drips"] [data-save-as]')!.click(); });
  await type(document.querySelector<HTMLInputElement>('[aria-label="Screen name"]')!, 'Big DRIPs');
  await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('[data-screen="drips"] [data-screen-actions] button')).find((b) => b.textContent === 'Save')!.click(); });
  expect(prefs.get().screensOwn.map((o) => [o.id, o.name, splitTree(o.def.tree).filters.dripAdjUsd])).toEqual([['own-1', 'Big DRIPs', '>5']]);
  expect(prefs.get().screenDrafts).toEqual({}); // the edit left DRIPs, which is as in code again
  expect(document.querySelector('[data-screen="own-1"]')).not.toBeNull();
  expect(prefs.get().screenPick).toEqual(['own-1']); // it stays selected under its new name
  expect(on('own-1')).toBe(true);
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [aria-expanded]')!.click(); });
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-screen="own-1"] [data-delete]')!.click(); });
  expect(prefs.get().screensOwn).toEqual([]);
  expect([prefs.get().screenPick, prefs.get().filters]).toEqual([[], {}]);
  // the record of before outlived the edits: the sort and the hidden columns are back
  expect(prefs.get().sort).toEqual({ key: 'marketCap', dir: -1 });
  expect(prefs.get().hidden.slice().sort()).toEqual(['beta', 'dividendAmount', 'drip', 'dripAdj', 'dripAdjUsd', 'dripUsd']);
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
  const details = document.querySelector('[data-screen="no-trap"]')!;
  expect(details.querySelector('[data-formula]')!.textContent).toBe(`${columnLabel('dividendAmount')} >0 AND !Dividends Trap AND !Fundamental dividend trap AND !K-1 partnership`);
  expect(details.querySelector('[data-filter]')).toBeNull();
  expect(details.querySelector('[data-matches]')!.textContent).toBe('Matches: open Positions to count');
  await press(row('no-trap'));
  expect(prefs.get().filters).toEqual({ dividendAmount: '>0' });
  expect(prefs.get().screenTree).not.toBeNull();
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], screensOwn: [], screenDrafts: {} });
  await act(async () => root.unmount());
});

test('the screener keeps no kind: applying a screen leaves the Funds and Stocks of the Positions head card as they are', async () => {
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, positionsOf: 'stock', screensOwn: [], screenDrafts: {} });
  const { act, root, press } = await setup();
  await press(row('drips'));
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

// ---- the list and the builder (plan composable-screener, step 2); every symbol and number is made up ----

const reset = async () => {
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ tab: 'summary', search: '', filters: {}, screenTree: null, hidden: [], positionsOf: 'all', screenBefore: null, screensOwn: [], screenDrafts: {}, screenPick: [], screenOp: 'AND' });
};

test('one list of the screens by group; a click turns a screen on, a second click off and leaves Funds and Stocks alone', async () => {
  const { QUALITY_SCREENS } = await import('../app/quality-presets');
  const { prefs, setPrefs } = await import('../app/prefs');
  await reset();
  setPrefs({ positionsOf: 'stock' });
  const { act, root, press } = await setup();
  expect(Array.from(document.querySelectorAll('[data-screen] [data-name]')).map((b) => b.textContent)).toEqual(['DRIPs', 'Dividends Trap', 'No Dividends Trap', 'K-1 in portfolio', 'Quality Dividend Compounders', 'Steady Base & FCF Growth', ...QUALITY_SCREENS.map((s) => s.name),
    'Dividend yield vs SPY', 'Dividend growth 5Y', 'Chowder number', 'FCF covers dividend', 'Low debt', 'ROE average', 'Market cap at least',
    'Meaningful yield', 'Dividend streak', 'Dividend growth rate', 'Safe payout', 'Conservative leverage', 'Interest coverage', 'High ROIC', 'Forward P/E', 'True net buyback', 'Shareholder yield', 'Low beta', '1099 only']);
  expect(Array.from(document.querySelectorAll('[data-screen-group]')).map((g) => [g.getAttribute('data-screen-group'), g.querySelectorAll('[data-screen]').length])).toEqual([['ready', 6], ['quality', QUALITY_SCREENS.length], ['hamlin', 7], ['bahnsen', 12]]);
  // the explanation does not repeat the name
  expect(row('b-coverage').textContent).toBe('Interest coverageEBIT covers the interest at least 5 times');
  const status = () => document.querySelector('[data-pick-state]')!.textContent;
  expect(status()).toBe('Nothing selected');
  await press(row('drips'));
  expect(on('drips')).toBe(true);
  expect(status()).toStartWith('Selected: 1');
  await press(row('drips'));
  expect(on('drips')).toBe(false);
  // a click on the box itself toggles once, not twice
  await press(row('drips').querySelector('input')!);
  expect(on('drips')).toBe(true);
  await press(row('drips').querySelector('input')!);
  expect(prefs.get().filters).toEqual({});
  expect(prefs.get().screenTree).toBeNull();
  expect(prefs.get().positionsOf).toBe('stock');
  await reset();
  await act(async () => root.unmount());
});

test('several screens: a second one joins with AND, the switch to OR gives another view, the chips show and take out, Clear Filters clears the pick', async () => {
  const { prefs } = await import('../app/prefs');
  await reset();
  const { act, root, press } = await setup();
  const sw = () => document.querySelector('[data-combinator]')!;
  const joins = () => Array.from(document.querySelectorAll('[data-join]')).map((j) => j.textContent);
  expect(sw().getAttribute('data-combinator')).toBe('off');
  await press(row('drips'));
  expect(sw().getAttribute('data-combinator')).toBe('off');
  const one = JSON.stringify([prefs.get().filters, prefs.get().screenTree, prefs.get().sort]);
  await press(row('k1'));
  expect(prefs.get().screenPick).toEqual(['drips', 'k1']);
  expect([on('drips'), on('k1')]).toEqual([true, true]);
  expect(chips()).toEqual(['drips', 'k1']);
  expect(joins()).toEqual(['AND']);
  expect(sw().getAttribute('data-combinator')).toBe('AND');
  expect(prefs.get().screenTree?.combinator).toBe('AND');
  expect(prefs.get().screenTree?.children.length).toBe(2);
  expect(prefs.get().sort.key).toBe('dripAdjUsd');
  await press(sw().querySelector('button')!);
  expect(prefs.get().screenOp).toBe('OR');
  expect(prefs.get().screenTree?.combinator).toBe('OR');
  expect(joins()).toEqual(['OR']);
  expect(on('k1')).toBe(true);
  // ✕ on a chip takes its screen out, one selected screen is today's view again
  await press(document.querySelector('[data-picked="k1"] button')!);
  expect(chips()).toEqual(['drips']);
  expect(prefs.get().screenPick).toEqual(['drips']);
  expect(JSON.stringify([prefs.get().filters, prefs.get().screenTree, prefs.get().sort])).toBe(one);
  expect(sw().getAttribute('data-combinator')).toBe('off');
  await press(row('trap'));
  expect(prefs.get().screenPick).toEqual(['drips', 'trap']);
  const { clearedView } = await import('../app/screens');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  await act(async () => { setPrefs(clearedView(prefs.get(), DEFAULT_PREFS)); });
  expect(prefs.get().screenPick).toEqual([]);
  expect(prefs.get().screenTree).toBeNull();
  expect(prefs.get().screenOp).toBe('AND');
  await reset();
  await act(async () => root.unmount());
});

// the field of the list; a mouse is the pointer here (app/focus.ts finePointer)
const searching = async () => {
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScreensPanel } = await import('./ScreensPanel');
  await reset();
  const media = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: q === '(pointer: fine)', media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  const Page = () => { const [open, setOpen] = useState(true); return <div data-scroll><ScreensPanel open={open} onClose={() => setOpen(false)} /></div>; };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Page />); });
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const type = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), value);
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const key = async (k: string) => { await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
  const done = async () => { window.matchMedia = media; await reset(); await act(async () => root.unmount()); };
  return { click, type, key, done, opened: () => document.getElementById('screens-wrap')!.classList.contains('open') };
};

test('the field: the cursor stands in it, words filter the list, a click keeps the list and the text, Esc clears and then closes', async () => {
  const { click, type, key, done, opened } = await searching();
  expect(document.activeElement).toBe(field());
  const all = listed().length;
  await type('forward');
  expect(listed()).toEqual(['b-pe']);
  await click(row('b-pe'));
  expect([on('b-pe'), listed(), field().value, opened()]).toEqual([true, ['b-pe'], 'forward', true]);
  await click(row('b-pe'));
  expect([on('b-pe'), listed(), field().value, opened()]).toEqual([false, ['b-pe'], 'forward', true]);
  await type('zzz');
  expect(listed()).toEqual([]);
  expect(document.querySelector('[data-no-match]')!.textContent).toBe('No match');
  await key('Escape');
  expect([field().value, listed().length, opened()]).toEqual(['', all, true]);
  await key('Escape');
  expect(opened()).toBe(false);
  await done();
});

test('the arrow in the field folds the list and leaves the selected line; a click into the field or typing opens it again', async () => {
  const { click, type, done } = await searching();
  const body = () => document.querySelector('[data-panel-body]');
  const fold = () => document.querySelector('[data-filter-toggle]')!;
  await click(row('drips'));
  expect(fold().getAttribute('aria-expanded')).toBe('true');
  await click(fold());
  expect(body()).toBeNull();
  expect(fold().getAttribute('aria-expanded')).toBe('false');
  expect(chips()).toEqual(['drips']);
  await click(field());
  expect(body()).not.toBeNull();
  await click(fold());
  await type('low');
  expect(body()).not.toBeNull();
  // the guide takes the place of the list, and back
  await click(document.querySelector('[data-screens-guide-toggle]')!);
  expect([document.querySelector('[data-quality-guide]') !== null, listed().length]).toEqual([true, 0]);
  await click(document.querySelector('[data-screens-guide-toggle]')!);
  expect(listed().length).toBeGreaterThan(0);
  await done();
});

test('the keys: Enter toggles the first match, the arrows walk the boxes and come back to the field, Enter on a box toggles it', async () => {
  const { type, key, done } = await searching();
  await type('forward');
  await key('Enter');
  expect(on('b-pe')).toBe(true);
  await key('Enter');
  expect(on('b-pe')).toBe(false);
  await type('');
  await key('ArrowDown');
  expect(document.activeElement).toBe(row('drips').querySelector('input'));
  await key('ArrowDown');
  expect(document.activeElement).toBe(row('trap').querySelector('input'));
  await key('Enter');
  expect([on('trap'), on('drips')]).toEqual([true, false]);
  await key('ArrowUp');
  await key('ArrowUp');
  expect(document.activeElement).toBe(field());
  await done();
});

test('a filter typed in a column head is told apart from nothing selected', async () => {
  const { setPrefs } = await import('../app/prefs');
  const { act } = await import('react');
  const { done } = await searching();
  await act(async () => { setPrefs({ tab: 'positions', filters: { beta: '>1' } }); });
  expect(document.querySelector('[data-pick-state]')!.textContent).toBe('Filtered by hand, no screen is selected');
  await done();
});

test('a shared copy of a ready screen: a click ticks the clicked one, a second click takes it out', async () => {
  const { setPrefs } = await import('../app/prefs');
  const { DRIPS_DEF } = await import('../app/screens');
  const { act } = await import('react');
  const { click, done } = await searching();
  await act(async () => { setPrefs({ screenShared: { name: 'Demo', def: DRIPS_DEF } }); });
  await click(row('drips'));
  expect([on('drips'), on('shared')]).toEqual([true, false]);
  await click(row('drips'));
  expect([on('drips'), on('shared')]).toEqual([false, false]);
  await act(async () => { setPrefs({ screenShared: null }); });
  await done();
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
    const details = document.querySelector('[data-screen="no-trap"]')!;
    expect(details.querySelector('[data-save-as]')).toBeNull();
    const target = details.querySelector(`[data-rule="${id}"], [data-group="${id}"]`)!;
    const button = Array.from(target.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remove this"]'))[0]!;
    await press(button);
    const draft = prefs.get().screenDrafts['no-trap']!;
    expect(findNode(draft.tree, id)).toBeNull();
    expect(sameDef(draft, NO_TRAP_DEF)).toBe(false);
    NO_TRAP.filter((o) => o !== id).forEach((o) => expect(findNode(draft.tree, o)).not.toBeNull());
    expect(details.querySelector('[data-save-as]')).not.toBeNull();
    const reloaded = loadPrefs({ getItem: () => JSON.stringify(prefs.get()) });
    expect(sameDef(reloaded.screenDrafts['no-trap']!, draft)).toBe(true);
    await act(async () => { details.querySelector<HTMLButtonElement>('[data-reset]')!.click(); });
    expect(prefs.get().screenDrafts['no-trap']).toBeUndefined();
    NO_TRAP.forEach((o) => expect(document.querySelector(`[data-screen="no-trap"] [data-rule="${o}"], [data-screen="no-trap"] [data-group="${o}"]`)).not.toBeNull());
    await act(async () => root.unmount());
  }
  setPrefs({ screenDrafts: {} });
});

test('removing the named rules of No Dividends Trap: a click applies the draft; every rule removed lists every security', async () => {
  const { prefs } = await import('../app/prefs');
  await reset();
  const { act, root, press, expand } = await setup();
  await expand('no-trap');
  const details = () => document.querySelector('[data-screen="no-trap"]')!;
  const remove = (id: string) => Array.from(details().querySelectorAll<HTMLButtonElement>(`[data-rule="${id}"] button[aria-label^="Remove this"]`))[0]!;
  await press(remove('n2'));
  await press(remove('n3'));
  await press(remove('n4'));
  await press(row('no-trap'));
  expect(prefs.get().filters).toEqual({ dividendAmount: '>0' });
  expect(prefs.get().screenTree).toBeNull();
  await reset();
  await act(async () => root.unmount());
  const second = await setup();
  await second.expand('no-trap');
  await second.press(remove('n1'));
  await second.press(remove('n2'));
  await second.press(remove('n3'));
  await second.press(remove('n4'));
  expect(details().querySelector('[data-formula]')!.textContent).toBe('Every security');
  await reset();
  await second.act(async () => second.root.unmount());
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
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const off = () => document.querySelector('[data-combinator]')!.getAttribute('data-combinator') === 'off';
  expect(reset().disabled).toBe(true);
  expect(reset().getAttribute('aria-label')).toBe('Clear the selected screens');
  await click(row('drips'));
  expect(reset().disabled).toBe(false);
  await click(reset());
  expect(prefs.get().screenPick).toEqual([]);
  expect(reset().disabled).toBe(true);
  await click(row('drips'));
  await click(row('k1'));
  await click(row('trap'));
  expect(prefs.get().screenPick.length).toBe(3);
  expect(off()).toBe(false);
  await click(reset());
  expect(prefs.get().screenPick).toEqual([]);
  expect(off()).toBe(true);
  expect(reset().disabled).toBe(true);
  await act(async () => { root.unmount(); });
});
