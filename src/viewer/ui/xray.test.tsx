/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The X-ray switch on the pages, on the made-up book: off is today's page and asks for no holdings, on replaces the funds
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { IT, POSITIONS, book, demo, look } from '../../test/xray-book';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
let restore = (): void => undefined;
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); restore(); });
  GlobalRegistrator.unregister();
});

const ds = book(...POSITIONS);
let asked = 0;
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const rows = (table: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-${table}] > tbody > tr[data-row-key]`));
const act = async (fn: () => unknown) => { const react = await import('react'); await react.act(async () => { await fn(); await new Promise((r) => setTimeout(r, 5)); }); };
const click = (sel: string) => act(() => { q(sel)!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const SWITCH = '[data-xray-switch] [role="switch"]';

/** the feed with a counter in place of the network, the switch off, an empty page */
async function setup(state: ReturnType<typeof look> | null) {
  const { LOOK } = await import('../app/look-through-feed');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { createRoot } = await import('react-dom/client');
  if (!roots.length) {
    const ensure = LOOK.ensure;
    const before = LOOK.store.get();
    LOOK.ensure = async () => { asked += 1; };
    restore = () => { LOOK.ensure = ensure; LOOK.store.set(before); setPrefs({ xray: false, allocTab: {} }); };
  }
  await act(() => { roots.splice(0).forEach((r) => r.unmount()); LOOK.store.set(state); setPrefs({ xray: false, allocTab: {}, tables: {} }); });
  asked = 0;
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  return { root, LOOK, prefs, setPrefs };
}

test('Categories: off as before and no request; on, an opened category, and off again the same page', async () => {
  const { root, prefs } = await setup(look());
  const { Categories } = await import('./Categories');
  await act(() => root.render(<Categories ds={ds} accounts={[demo]} today="2026-12-24" />));
  const page = () => [q('[data-categories-table]')!.innerHTML, q('[data-donut]')!.innerHTML];
  const off = page();
  expect(asked).toBe(0);
  expect(off[0]).toContain('Invested');
  await click(SWITCH);
  expect(prefs.get().xray).toBe(true);
  expect(asked).toBeGreaterThan(0);
  expect(rows('categories-table')[0]!.textContent).toBe(`${IT}$2,400.00$1,000.00$1,400.0048.00%`);
  expect(q('[data-categories-table] thead')!.textContent).not.toContain('Invested');
  expect(q('[data-xray-note]')!.textContent).toStartWith('2 of 3 funds expanded');
  await act(() => rows('categories-table')[0]!.click());
  const row = rows('category-table')[0]!;
  expect(row.textContent).toContain('AAAA');
  expect(row.textContent).toContain('100.00%');
  expect(row.textContent).toContain('48.00%');
  await act(() => row.click());
  expect(rows('look-via').map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual([['FNDA', '50.00%', '$1,000.00'], ['FNDB', '40.00%', '$400.00']]);
  await click('[data-categories-back]');
  await click(SWITCH);
  expect(page()).toEqual(off);
});

test('while the holdings are read the page says so, keeps the switch and never shows the old numbers', async () => {
  const { root, setPrefs } = await setup(null);
  const { Categories } = await import('./Categories');
  setPrefs({ xray: true });
  await act(() => root.render(<Categories ds={ds} accounts={[demo]} today="2026-12-24" />));
  expect(Array.from(document.querySelectorAll('[data-empty="categories"]')).map((e) => e.textContent)).toEqual(['Reading the holdings of your funds', 'Reading the holdings of your funds']);
  expect(q(SWITCH)).not.toBeNull();
  expect(q('[data-categories-table]')).toBeNull();
  expect(q('[data-categories-export]')).toBeNull();
});

test('an address of an X-ray category opens it, also when asked before the holdings are here', async () => {
  const { root, LOOK, setPrefs } = await setup(null);
  const { Categories } = await import('./Categories');
  const { askedCategory, shownCategory } = await import('../app/category-address');
  setPrefs({ xray: true });
  askedCategory.set('funds-not-expanded');
  await act(() => root.render(<Categories ds={ds} accounts={[demo]} today="2026-12-24" />));
  expect([askedCategory.get(), q('[data-category-detail]')]).toEqual(['funds-not-expanded', null]);
  await act(() => LOOK.store.set(look()));
  expect(q('[data-category-detail="Funds not expanded"]')).not.toBeNull();
  expect([askedCategory.get(), shownCategory.get()]).toEqual([null, 'funds-not-expanded']);
  // a category that exists only with X-ray off shows the list
  await act(() => askedCategory.set('funds'));
  expect(q('[data-categories-table]')).not.toBeNull();
});

test('Summary: the Allocation card follows the switch and asks nothing while it is off', async () => {
  const { root, setPrefs } = await setup(look());
  const { Summary } = await import('./Summary');
  await act(() => root.render(<Summary ds={ds} accounts={[demo]} title="Demo" today="2026-12-24" />));
  expect(asked).toBe(0);
  expect(q('[data-card="allocation"] [data-donut]')!.textContent).toContain('Funds');
  await act(() => setPrefs({ xray: true }));
  expect(asked).toBeGreaterThan(0);
  expect(q('[data-card="allocation"] [data-donut]')!.textContent).toContain('48.00%');
  expect(q('[data-card="allocation"] [data-xray-note]')).not.toBeNull();
});

test('the made-up categories are said in Russian too', async () => {
  const { lang, setLang } = await import('../app/i18n');
  const { builtName } = await import('./HoldingsDonut');
  const before = lang.get();
  await act(() => setLang('ru'));
  expect(['Bonds', 'Rest of expanded funds', 'Funds not expanded'].map(builtName)).toEqual(['Облигации', 'Остаток раскрытых фондов', 'Нераскрытые фонды']);
  await act(() => setLang(before));
});
