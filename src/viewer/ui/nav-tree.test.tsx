/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The navigation tree as the app draws it (the scope tree plan, 2026-12-03): the strip with the 401k and its money sources
// as part chips, the site map with the reference copies, and the line of a reference copy; in the app the Work leaf of the
// ADP Workforce pay with Taxes as its only page, and the notifications map. Made-up accounts and amounts only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const FIDELITY = [{ number: 'X0001111', name: 'Alpha', group: 'Investment' }, { number: 'X0002222', name: 'Beta', group: 'Retirement' }];

test('the strip: All, Fidelity with its groups, ADP 401k with its money sources; a part ticks the 401k with only it', async () => {
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScopeStrip } = await import('./ScopeStrip');
  const { buildTree, treeWords } = await import('../app/scope-tree');
  type Change = { ticked: Set<string>; hidden: Array<'roth' | 'pretax' | 'employer' | 'other'> };
  const tree = buildTree({ fidelity: FIDELITY, k401: true }, treeWords());
  const seen: string[] = [];
  function Strip() {
    const [ticked, setTicked] = useState<Set<string>>(new Set());
    const [hidden, setHidden] = useState<Change['hidden']>([]);
    const take = (c: Change) => { seen.push(`${Array.from(c.ticked).join(',')}|${c.hidden.join(',')}`); setTicked(c.ticked); setHidden(c.hidden); };
    return <ScopeStrip root={tree} shown={ticked} folded={() => false} onFold={() => {}} onMove={() => {}}
      onShown={(next) => take({ ticked: next, hidden })} parts={{ hidden, onChange: take }} />;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Strip />));
  const chips = () => Array.from(document.querySelectorAll('[data-scope]')).map((el) => el.getAttribute('data-scope'));
  expect(chips()).toEqual(['all', 'fidelity', 'group:fidelity/Investment', 'fidelity:X0001111', 'group:fidelity/Retirement', 'fidelity:X0002222',
    'adp:401k', 'part:roth', 'part:pretax', 'part:employer', 'part:other']);
  // short labels on the chips, the full names in the tooltips; the 401k alone in ADP says both
  const label = (id: string) => Array.from(document.querySelector(`[data-scope="${id}"]`)!.children).filter((el) => el.tagName === 'SPAN').pop()!.textContent;
  expect(label('all')).toBe('All');
  expect(label('adp:401k')).toBe('ADP 401k');
  expect(label('part:other')).toBe('Earnings and other');
  expect(document.querySelector('[data-scope="part:roth"]')!.getAttribute('title')).toContain('the balance is never split');
  // the 401k folds its parts by its own ▶, a click on the chip itself does not fold
  expect(document.querySelector('[data-scope="adp:401k"] [data-fold]')!.getAttribute('aria-expanded')).toBe('true');
  // a click on a part: the 401k ticked with only that part
  await act(async () => { (document.querySelector('[data-scope="part:roth"]') as HTMLElement).click(); });
  expect(seen[seen.length - 1]).toBe('adp:401k|pretax,employer,other');
  // its box: another part on as well
  await act(async () => { document.querySelector<HTMLInputElement>('[data-scope="part:pretax"] input')!.click(); });
  expect(seen[seen.length - 1]).toBe('adp:401k|employer,other');
  // the 401k chip: only it, every part again
  await act(async () => { (document.querySelector('[data-scope="adp:401k"]') as HTMLElement).click(); });
  expect(seen[seen.length - 1]).toBe('adp:401k|');
  await act(async () => root.unmount());
});

test('the site map lists the pages with their scopes and the seven reference copies; a reference copy says what it is', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ReferenceNote, SiteMap } = await import('./SiteMap');
  const { buildTree, treeWords } = await import('../app/scope-tree');
  const tree = buildTree({ fidelity: FIDELITY, k401: true }, treeWords());
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<SiteMap root={tree} have={{ fidelity: true, adp: true, taxYears: false }} />));
  const pages = Array.from(document.querySelectorAll('[data-map-page]')).map((el) => el.getAttribute('data-map-page'));
  expect(pages).toContain('summary');
  expect(pages).toContain('activity');
  const summary = document.querySelector('[data-map-page="summary"]')!;
  expect(Array.from(summary.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual(['#summary', '#summary/all', '#summary/fidelity', '#summary/adp']);
  const refs = document.querySelectorAll('[data-map-reference]');
  expect(refs.length).toBe(7);
  // a reference copy with data links to itself and to the new page to compare with; Taxes with no year read is greyed
  const adp = document.querySelector('[data-map-reference="adpSummary"]')!;
  expect(Array.from(adp.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual(['#reference/adp-summary', '#summary/adp']);
  const taxes = document.querySelector('[data-map-reference="taxes"]')!;
  expect(taxes.querySelector('a')).toBeNull();
  expect(taxes.textContent).toContain('no data read yet');
  // the notifications map has its own line under the pages
  const notices = document.querySelector('[data-map-notices]')!;
  expect(Array.from(notices.querySelectorAll('a')).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([['#notices', 'Notifications map']]);
  await act(async () => root.render(<ReferenceNote name="Fidelity Summary" page="summary" scope="fidelity" />));
  // inline (it stands in the footer after the site map link): "Reference copy" and the new page it is compared with
  const note = document.querySelector('[data-reference-note]')!;
  expect(note.tagName).toBe('SPAN');
  expect(note.getAttribute('title')).toBe('Reference copy of Fidelity Summary: the page as it was before the new navigation');
  expect(note.textContent).toBe('Reference copy · Summary · Fidelity');
  expect(Array.from(note.querySelectorAll('a')).map((a) => [a.getAttribute('href'), a.getAttribute('target')])).toEqual([['#summary/fidelity', null]]);
  await act(async () => root.unmount());
});

// a made-up Workforce read and a made-up 401k history (no real amounts)
const PAY_YEAR = { year: '2026', lastPayDate: '2026-11-27', payDates: 23, readPayDate: '2026-11-27', wages: 1234.5, federalTax: 100, socialSecurityTax: 50, medicareTax: 25, stateTax: 0, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0,
  taxes: { 'Federal Income Tax': 100, 'Social Security Tax': 50, 'Medicare Tax': 25 }, pretax401k: 60, roth401k: 30, otherPretax: 20, asOf: '2026-11-28T00:00:00.000Z' };
const ADP_STORE = { version: 1 as const, at: '2026-11-28T00:00:00.000Z', through: '2026-11-27', rows: [{ date: '2026-11-15', payDate: '2026-11-15', fund: 'Made-up Fund', type: 'Contribution Roth', kind: 'contribution' as const, source: 'roth' as const, quantity: 1, price: 10, net: 10 }] };

test('the app: Work in the tree once Workforce is read; Work alone shows only Taxes with the pay; #notices and the Settings rows', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { adpHistory, workforce } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { routeView } = await import('../app/route');
  const { App } = await import('./App');
  setPrefs({ scope: ['all'], tab: 'summary', taxYear: '' });
  routeView.set({ kind: 'page' });
  adpHistory.set(ADP_STORE);
  workforce.set({ version: 1, at: '2026-11-28T00:00:00.000Z', years: [PAY_YEAR], w2: [] });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await (await import('./lazyPages')).loadPages(); // the pages are chunks of their own (review PERF1)
  await act(async () => root.render(<App />));
  const chips = () => Array.from(document.querySelectorAll('[data-scope]')).map((el) => el.getAttribute('data-scope'));
  const tabs = () => Array.from(document.querySelectorAll('[data-main-tab]')).map((el) => el.getAttribute('data-main-tab'));
  // All -> ADP -> 401k (with its parts), Work; ADP is the only source read, so All draws its two leaves itself (chipKids)
  expect(chips()).toEqual(['all', 'adp:401k', 'part:roth', 'part:pretax', 'part:employer', 'part:other', 'adp:pay']);
  const label = (id: string) => Array.from(document.querySelector(`[data-scope="${id}"]`)!.children).filter((el) => el.tagName === 'SPAN').pop()!.textContent;
  expect([label('adp:401k'), label('adp:pay')]).toEqual(['401k', 'Work']);
  expect(document.querySelector('[data-scope="adp:pay"]')!.getAttribute('title')).toContain('ADP Workforce');
  // All: the 401k pages and Taxes for the pay
  expect(tabs()).toEqual(['summary', 'taxes', 'activity']);
  // a click on Work: only it, only Taxes, the pay card of its year
  await act(async () => { (document.querySelector('[data-scope="adp:pay"]') as HTMLElement).click(); });
  expect(tabs()).toEqual(['taxes']);
  expect(document.querySelector('main')!.getAttribute('data-tab')).toBe('taxes');
  expect(document.querySelector('[data-taxes-pay]')!.getAttribute('data-taxes')).toBe('2026');
  const lines = Array.from(document.querySelectorAll('[data-pay-line]')).map((el) => el.getAttribute('data-pay-line'));
  // the wages like box 1 and 16, the taxes by kind (the four main ones, even at $0), the 401(k) lines, the rest without names yet
  expect(lines).toEqual(['wages', 'federalWages', 'njWages', 'taxes', 'federalTax', 'socialSecurityTax', 'medicareTax', 'stateTax', 'retirement', 'pretax401k', 'roth401k', 'benefits', 'notSplit']);
  expect(document.querySelector('[data-pay-line="taxes"]')!.textContent).toContain('$175.00');
  // 1234.50 - 60 - 20 = 1154.50
  expect(document.querySelector('[data-pay-line="federalWages"]')!.textContent).toContain('$1,154.50');
  expect(document.querySelector('[data-pay-line="federalTax"]')!.getAttribute('title')).toContain('ADP: Federal Income Tax');
  expect(document.querySelector('[data-card="tax-pay"] [data-check]')!.getAttribute('data-check')).toBe('ok');
  // As of names the Workforce read
  expect(document.querySelector('[data-scope-title]')!.textContent).not.toBe('');
  // the notifications map: drawn in place of the page, no tab chosen; ✕ goes back to Taxes
  await act(async () => routeView.set({ kind: 'notices' }));
  expect(document.querySelector('[data-notices-map]')).not.toBeNull();
  expect(document.querySelector('main')!.getAttribute('aria-label')).toBe('Notifications map');
  expect(document.querySelectorAll('[data-main-tab][aria-selected="true"]').length).toBe(0);
  await act(async () => (document.querySelector('[data-notices-close]') as HTMLElement).click());
  expect(document.querySelector('[data-notices-map]')).toBeNull();
  expect(document.querySelector('main')!.getAttribute('data-tab')).toBe('taxes');
  // ⚙️ Settings: the notifications map under 🔔 as before the tree; the site map only next to the copyright in the footer
  // (owner 2026-12-05: "site map should be only in footer"); no link of the app opens a page of its own in a new tab
  expect(document.querySelector('[data-open-notices]')).not.toBeNull();
  expect(Array.from(document.querySelectorAll('a[href="#sitemap"]')).map((a) => [a.closest('footer') !== null, a.getAttribute('target')])).toEqual([[true, null]]);
  expect(document.querySelectorAll('a[target="_blank"][href^="#"]').length).toBe(0);
  // a reference copy (from the site map): its note in the footer, nothing between the tabs panel and the cards
  await act(async () => routeView.set({ kind: 'reference', tab: 'adpSummary' }));
  expect(document.querySelector('footer [data-reference-note]')!.textContent).toBe('Reference copy · Summary · ADP');
  // (the 🔍 Screens overlay after it takes no room: a sticky box of no height)
  const wrap = Array.from(document.querySelector('[data-tabs-wrap]')!.children).filter((c) => !c.querySelector('[data-overlay="screens-wrap"]'));
  expect(wrap[wrap.length - 1]!.hasAttribute('data-tabs-panel')).toBe(true);
  expect(document.querySelectorAll('a[href="#sitemap"]').length).toBe(1);
  await act(async () => routeView.set({ kind: 'page' }));
  await act(async () => (document.querySelector('[data-open-notices]') as HTMLElement).click());
  expect(routeView.get().kind).toBe('notices');
  await act(async () => root.unmount());
  routeView.set({ kind: 'page' });
  adpHistory.set(null);
  workforce.set(null);
  setPrefs({ scope: ['all'], tab: 'summary' });
});

test('the app with nothing read: #notices still shows the map (a first setup has notices too)', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { adpHistory, workforce, dataset } = await import('../app/data');
  const { routeView } = await import('../app/route');
  const { App } = await import('./App');
  adpHistory.set(null);
  workforce.set(null);
  dataset.set({ ds: null, source: null, error: null }); // "nothing read" means no Fidelity copy left by another file either
  routeView.set({ kind: 'notices' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await (await import('./lazyPages')).loadPages(); // the pages are chunks of their own (review PERF1)
  await act(async () => root.render(<App />));
  expect(document.querySelector('[data-notices-map]')).not.toBeNull();
  expect(document.querySelector('[data-tabs-panel]')).toBeNull();
  await act(async () => root.unmount());
  routeView.set({ kind: 'page' });
});
