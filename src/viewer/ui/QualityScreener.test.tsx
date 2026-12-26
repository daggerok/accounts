/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The page /quality and the guide on made-up companies: the tabs, the switches, the list of filters, the breakdown, an example applied here
// and on Positions
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { QualityRaw } from '../../shared/quality';

// no animations here: the guide's window opens and closes at once (Zoom's path for a browser without Element.animate);
// put back afterwards, the other test files share the same classes
let animate: unknown;
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1243/' });
  const proto = Element.prototype as unknown as { animate?: unknown };
  animate = proto.animate;
  proto.animate = undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // no transition to wait for: a change of the view simply happens
  window.matchMedia = ((q: string) => ({ matches: q.indexOf('reduce') >= 0, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { QUALITY } = await import('../app/quality-feed');
  // the stores live on in the test files after this one
  await act(async () => { roots.forEach((r) => r.unmount()); setPrefs({ ...DEFAULT_PREFS }); QUALITY.store.set(null); });
  (Element.prototype as unknown as { animate?: unknown }).animate = animate;
  GlobalRegistrator.unregister();
});

const GOOD: QualityRaw = {
  name: 'Demo Foods Inc.', sector: 'Consumer Defensive', industry: 'Packaged Foods', businessType: 'regular', dividendYield: 2, fcfMargin: 18, fcfToNi: 1, revenueGrowth5y: 5, revenueWorstYear5y: -1,
  grossMargin: 50, operatingMargin: 20, roic: 20, netDebtToEbitda: 1, debtToEquity: 0.5, interestCoverage: 10, dividendsSum: 20, dividendsJudged: 10,
  fcfNegativeYears5y: 0, fcfPayout: 40, sharesChange1y: -1, sharesChange5y: -5, dividendCut5y: false,
};
const rows: Record<string, QualityRaw> = {
  FAKE1: GOOD, FAKE2: { ...GOOD, name: 'Demo Labs Inc.', sector: 'Technology', industry: 'Software' }, FAKE3: { ...GOOD, name: 'Demo Gap Inc.', roic: null },
  FAKE4: { ...GOOD, name: 'Demo Debt Inc.', netDebtToEbitda: 5 }, FAKE5: { ...GOOD, name: 'Demo NoPay Inc.', dividendYield: 0 },
};
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const keys = () => Array.from(document.querySelectorAll('[data-quality-list] > tbody > tr[data-row-key]')).map((r) => r.getAttribute('data-row-key'));
const click = async (el: HTMLElement | null | undefined) => { const { act } = await import('react'); await act(async () => el!.click()); };
const byText = (role: string, text: string) => Array.from(document.querySelectorAll<HTMLElement>(`[role=${role}]`)).find((b) => b.textContent === text);

async function draw(what: 'page' | 'button' = 'page') {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { QUALITY } = await import('../app/quality-feed');
  const { QualityScreener } = await import('./QualityScreener');
  const { QualityGuideButton } = await import('./QualityGuideButton');
  await act(async () => { roots.splice(0).forEach((r) => r.unmount()); setPrefs({ ...DEFAULT_PREFS }); QUALITY.store.set({ loadedAt: Date.now(), rows }); });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(what === 'page' ? <QualityScreener /> : <QualityGuideButton />));
}

test('Quality Core in the clear sectors by default; the switches widen it', async () => {
  await draw();
  expect(keys()).toEqual(['FAKE1', 'FAKE5']);
  await click(byText('switch', 'Clear business sectors only'));
  expect(keys()).toEqual(['FAKE1', 'FAKE2', 'FAKE5']);
  await click(byText('switch', 'Keep N/A'));
  expect(keys()).toEqual(['FAKE1', 'FAKE2', 'FAKE5', 'FAKE3']);
  expect(q('[data-quality-count]')!.textContent).toBe('Search result: 4, rows displayed: 4');
  await click(q('[data-quality-reset]'));
  expect(keys()).toEqual(['FAKE1', 'FAKE5']);
  expect((q('[data-quality-reset]') as HTMLButtonElement).disabled).toBe(true);
});

test('the second tab asks for a safe dividend; a filter joins, the last one out leaves every company of the clear sectors', async () => {
  await draw();
  await click(byText('radio', 'Quality + Dividends'));
  expect(keys()).toEqual(['FAKE1']);
  await click(q('[data-pick=q-safe]'));
  expect(keys()).toEqual(['FAKE1', 'FAKE5', 'FAKE3', 'FAKE4']);
  await click(q('[data-pick=q-sell]'));
  expect(keys()).toEqual(['FAKE4']);
  expect(q('[data-formula]')!.textContent).toContain('Net debt / EBITDA >= 3x');
});

test('the list of filters: folded at first, found by a word, a click turns a filter on and off, the list and the text stay', async () => {
  const { act } = await import('react');
  const { prefs } = await import('../app/prefs');
  const { QUALITY_SCREENS } = await import('../app/quality-presets');
  await draw();
  const field = q('[data-filter-field]') as HTMLInputElement;
  const listed = () => Array.from(document.querySelectorAll('[data-screen]')).map((s) => s.getAttribute('data-screen'));
  const chips = () => Array.from(document.querySelectorAll('[data-picked]')).map((s) => s.getAttribute('data-picked'));
  const open = () => q('[data-fold=quality-filters]')!.getAttribute('data-open');
  const type = async (text: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })); });
  const press = async (el: HTMLElement, key: string) => act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
  expect(open()).toBe('no');
  expect(listed()).toEqual(QUALITY_SCREENS.map((s) => s.id));
  expect(Array.from(document.querySelectorAll('[data-screen-group]')).map((g) => g.getAttribute('data-screen-group'))).toEqual(['presets', 'rules']);
  expect(chips()).toEqual(['q-core']);
  expect(q('[data-quality-picked]')!.textContent).toBe('Selected: 1·Matches: 2 / 5');
  await type('interest coverage');
  expect(open()).toBe('yes');
  expect(listed()).toContain('q-interest-coverage');
  expect(listed()).not.toContain('q-gross-margin');
  await click(q('[data-pick=q-interest-coverage]'));
  expect(chips()).toEqual(['q-core', 'q-interest-coverage']);
  expect(q('[data-join]')!.textContent).toBe('AND');
  expect([open(), field.value]).toEqual(['yes', 'interest coverage']);
  await click(q('[data-pick=q-interest-coverage]'));
  expect(prefs.get().qualityView.picks).toEqual(['q-core']);
  await type('zzz');
  expect(q('[data-no-match]')).not.toBeNull();
  // Esc clears the text, the next one folds the list
  await press(field, 'Escape');
  expect([open(), field.value]).toEqual(['yes', '']);
  await press(field, 'Escape');
  expect(open()).toBe('no');
  // ↓ unfolds it and goes to the first row, ↑ goes back
  await press(field, 'ArrowDown');
  expect(open()).toBe('yes');
  expect(document.activeElement).toBe(q('[data-pick=q-core] input'));
  await press(document.activeElement as HTMLElement, 'ArrowUp');
  expect(document.activeElement).toBe(field);
  // a chip takes its filter out, the chevron of a row shows its formula and does not toggle it
  await click(q('[data-picked=q-core] button'));
  expect(chips()).toEqual([]);
  await click(q('[data-expand=q-roic]'));
  expect(q('#quality-q-roic-details [data-formula]')!.textContent).toContain('ROIC');
  expect(chips()).toEqual([]);
});

test('a click on a row opens the breakdown: the values, the norms and the fired switch', async () => {
  await draw();
  await click(q('[data-pick=q-core]'));
  await click(q('[data-row-key=FAKE4]'));
  expect(q('[data-quality-why]')!.textContent).toBe('Kill switches: Net debt / EBITDA 5x');
  const line = (id: string) => q(`[data-quality-breakdown] [data-row-key=${id}]`)!;
  expect(line('netDebtToEbitda').textContent).toContain('Kill switch');
  expect(line('netDebtToEbitda').querySelector('[data-quality-result]')!.getAttribute('data-quality-result')).toBe('red');
  expect(line('roic').querySelector('[data-quality-result]')!.getAttribute('data-quality-result')).toBe('dark');
  expect(line('grossMargin').textContent).toContain('>= 40%');
});

test('the guide has a line for every criterion and applies an example to the page', async () => {
  const { QUALITY_CRITERIA } = await import('../../shared/quality');
  const { prefs } = await import('../app/prefs');
  await draw();
  expect(q('[data-quality-guide]')).toBeNull();
  await click(q('[data-quality-guide-toggle]'));
  expect(document.querySelectorAll('[data-guide-criterion]').length).toBe(QUALITY_CRITERIA.length);
  await click(q('[data-guide-apply=q-sell]'));
  expect(prefs.get().qualityView).toMatchObject({ picks: ['q-sell'], guide: true });
  expect(keys()).toEqual(['FAKE4']);
  expect(q('[data-guide-apply=q-sell]')!.getAttribute('aria-pressed')).toBe('true');
});

test('from Positions the same example becomes its screen, with the score and the key columns on', async () => {
  const { prefs } = await import('../app/prefs');
  await draw('button');
  await click(q('[data-quality-guide-open]'));
  await click(q('[data-guide-apply=q-sell]'));
  const p = prefs.get();
  expect(p.screenPick).toEqual(['q-sell']);
  expect(p.screenTree!.children.length).toBe(5);
  expect(p.sort).toEqual({ key: 'q:score', dir: 1 });
  ['q:score', 'q:fcfMargin', 'q:roic', 'q:netDebtToEbitda'].forEach((k) => expect(p.hidden).not.toContain(k));
  expect(p.hidden).toContain('q:grossMargin');
});
