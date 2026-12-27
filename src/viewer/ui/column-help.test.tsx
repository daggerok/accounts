/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A column's explanation where its name stands (owner 2026-12-09: "tooltips are good idea to bring back as it was before",
// "I would rather see how we are jumping into the guide section with this searches when we do click"): resting the
// pointer on the SEC yield head shows the themed tooltip with its explanation, Esc closes it, it never stands in the way
// of the sort click, and the ⓘ opens the Guide searched for SEC yield with its entry marked. Every number is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Dataset, Position } from '../../shared/model';

let animate: unknown;
beforeAll(async () => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // the windows simply appear and go: happy-dom's animations would be cancelled after the test (ui/Zoom.tsx)
  const proto = Element.prototype as unknown as { animate?: unknown };
  animate = proto.animate;
  proto.animate = undefined;
  const { RANGES } = await import('../app/price-ranges');
  RANGES.store.set({ bySource: { stocks: {}, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked: ['AAA', 'BBB'] });
});
afterAll(() => {
  (Element.prototype as unknown as { animate?: unknown }).animate = animate;
  GlobalRegistrator.unregister();
});

const pos = (symbol: string, currentValue: number, secYield: number): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue, secYield, fields: {} });
const DS: Dataset = {
  version: 1, builtAt: '2026-11-25T15:00:00Z', asOf: null, warnings: [],
  accounts: [{ number: 'T0000001', name: 'Demo 1', group: 'G', balance: 300, asOf: '' }],
  positions: [pos('AAA', 200, 4.1), pos('BBB', 100, 2.2)],
};

const mount = async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Positions } = await import('./Positions');
  const { Guide } = await import('./Guide');
  const { closeGuide, guideState } = await import('../app/guide');
  const { useStore } = await import('./useStore');
  const { setPrefs } = await import('../app/prefs');
  const { loadRu } = await import('../app/i18n');
  await loadRu();
  setPrefs({ merge: false, search: '', filters: {}, sort: { key: 'symbol', dir: 1 } });
  guideState.set({ open: false, query: '', target: '', jump: 0 });
  function GuideHost() { const s = useStore(guideState); return <Guide open={s.open} onClose={closeGuide} />; }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<><Positions ds={DS} accounts={DS.accounts} /><GuideHost /></>); });
  return { act, root, guideState };
};
const label = () => document.querySelector<HTMLButtonElement>('[data-sort="secYield"]')!;
const tip = () => document.querySelector<HTMLElement>('[data-column-tip]');
const rest = async (el: Element) => {
  const { act } = await import('react');
  await act(async () => {
    el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    el.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false, pointerType: 'mouse' }));
    await new Promise((resolve) => { setTimeout(resolve, 350); });
  });
};

test('the pointer resting on the SEC yield head shows its explanation in the themed tooltip; Esc closes it; no title beside it', async () => {
  const { act, root } = await mount();
  expect(label().title).toBe('');
  expect(label().closest('th')!.title).toBe('');
  expect(tip()).toBeNull();
  await rest(label());
  expect(tip()!.textContent).toStartWith('SEC yield: the standardized 30-day yield the SEC prescribes for funds');
  expect(tip()!.textContent).toEndWith('ⓘ opens it in the Guide');
  expect(tip()!.getAttribute('role')).toBe('tooltip');
  expect(label().getAttribute('aria-describedby')).toBe(tip()!.id);
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(tip()).toBeNull();
  await act(async () => { root.unmount(); });
});

test('the tooltip lets the pointer through: a click on the name still sorts', async () => {
  const { act, root } = await mount();
  await rest(label());
  expect(tip()!.className.split(' ')).toContain('pointer-events-none');
  const { prefs } = await import('../app/prefs');
  await act(async () => { label().click(); });
  expect(prefs.get().sort.key).toBe('secYield');
  await act(async () => { root.unmount(); });
});

test('the ⓘ of SEC yield opens the Guide searched for SEC yield, its entry marked', async () => {
  const { act, root, guideState } = await mount();
  const link = document.querySelector<HTMLButtonElement>('[data-guide-link="positions:secYield"]')!;
  expect(link.getAttribute('aria-label')).toBe('SEC yield in the Guide');
  await act(async () => { link.click(); });
  await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 50); }); });
  expect(guideState.get().open).toBe(true);
  expect(document.querySelector<HTMLInputElement>('[data-guide-search]')!.value).toBe('SEC yield');
  const marked = document.querySelector('[data-guide-marked]');
  expect(marked?.getAttribute('data-guide-column')).toBe('positions:secYield');
  expect(document.querySelector('[data-guide-column="positions:secYield"] dd')!.textContent).toContain('stocks have none');
  // Esc closes the Guide
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(guideState.get().open).toBe(false);
  await act(async () => { root.unmount(); });
  guideState.set({ open: false, query: '', target: '', jump: 0 });
});

test('a touch screen: the first tap on the ⓘ shows the explanation, the second opens the Guide; another ⓘ or a press elsewhere closes it', async () => {
  const real = window.matchMedia;
  (window as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: q === '(hover: none)', media: q, addEventListener() {}, removeEventListener() {} });
  const { act, root, guideState } = await mount();
  const info = (key: string) => document.querySelector<HTMLButtonElement>(`[data-guide-link="positions:${key}"]`)!;
  const press = (el: Element) => act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); (el as HTMLElement).click(); });
  try {
    await press(info('secYield'));
    expect(guideState.get().open).toBe(false);
    expect(tip()!.textContent).toStartWith('SEC yield');
    expect(tip()!.textContent).toEndWith('Tap ⓘ again to open it in the Guide');
    expect(tip()!.className.split(' ')).not.toContain('pointer-events-none');
    await press(info('currentValue'));
    expect(document.querySelectorAll('[data-column-tip]').length).toBe(1);
    expect(tip()!.textContent).not.toStartWith('SEC yield');
    await press(document.body);
    expect(tip()).toBeNull();
    await press(info('secYield'));
    await press(info('secYield'));
    expect(guideState.get().open).toBe(true);
    expect(tip()).toBeNull();
  } finally {
    (window as { matchMedia: unknown }).matchMedia = real;
    await act(async () => { root.unmount(); });
    guideState.set({ open: false, query: '', target: '', jump: 0 });
  }
});
