/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Summary under a mix of Fidelity and the 401k (the scope tree plan, 2026-12-03): the Separate | Combined switch, the
// combined cards with every check passing, then what cannot be combined; one source alone: no switch. Made-up data only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { AdpStore } from '../../shared/adp/mykplan';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import { buildDataset } from '../../shared/parse';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const STORE: AdpStore = {
  version: 1, at: '2026-12-01T22:00:00Z', through: '2026-11-30',
  rows: [
    { date: '2026-01-15', payDate: '2026-01-15', fund: 'F', type: 'Contribution - Employee Roth 401k', kind: 'contribution', source: 'roth', quantity: 5, price: 20, net: 100 },
    { date: '2026-01-15', payDate: '2026-01-15', fund: 'F', type: 'Contribution - Employer Match', kind: 'contribution', source: 'match', quantity: 2.5, price: 20, net: 50 },
    { date: '2026-11-20', payDate: '', fund: 'F', type: 'Dividend', kind: 'dividend', source: '', quantity: 0.5, price: 21, net: 10.5 },
  ],
  balances: [{ date: '2026-01-31', fund: 'F', quantity: 7.5, price: 20.2, value: 151.5 }, { date: '2026-11-30', fund: 'F', quantity: 8, price: 22, value: 176 }],
};

test('a mix: Combined first with every check passing, then Fidelity only and the 401k only; Separate: both pages; one source: no switch', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ScopeSummary } = await import('./ScopeSummary');
  const { SummaryViewSwitch } = await import('./SummaryViewSwitch');
  const { prefs, setPrefs } = await import('../app/prefs');
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-02T21:00:00.000Z' });
  ds.history = { X10000001: [{ date: '2026-01-02', value: 1200 }, { date: '2026-12-01', value: 1525.5 }], '200000002': [{ date: '2026-01-02', value: 700 }, { date: '2026-12-01', value: 800 }] };
  expect(prefs.get().summaryView).toBe('combined');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (withFidelity: boolean, withAdp: boolean) => act(async () => root.render(
    <><SummaryViewSwitch have={{ fidelity: withFidelity, k401: withAdp }} /><ScopeSummary ds={ds} accounts={withFidelity ? ds.accounts : []} adp={withAdp ? STORE : null} hidden={[]} title="All" fidelityTitle="Fidelity" today="2026-12-02" /></>));
  // no transactions read: a deposit would count as profit, so what needs the money in and out says Not enough data
  const { acceptTxns } = await import('../app/data');
  await draw(true, true);
  for (const name of ['pnl', 'mix-pnl', 'mix-put-in']) expect(document.querySelector(`[data-combined-summary] [data-empty="${name}"]`)!.textContent).toContain('Not enough data');
  expect(document.querySelector('[data-mix-put-in]')).toBeNull();
  expect(document.querySelector('[data-card="mix-balance"] [data-period-change]')).toBeNull();
  // the Return line (% is the default) takes the money in and out of the balance: not drawn
  expect(document.querySelector('[data-card="mix-balance"] [data-chart-empty]')!.textContent).toContain('Not enough data');
  expect(document.querySelectorAll('[data-check="fail"]').length).toBe(0);
  // Fidelity's own page: the same, and no Total return in its facts
  await draw(true, false);
  expect(document.querySelector('[data-card="balance"] [data-empty="pnl"]')!.textContent).toContain('Not enough data');
  expect(document.querySelector('[data-card="balance"] [data-balance-facts]')!.textContent).toContain('--');
  await act(async () => acceptTxns({ version: 1, at: 't', synced: Object.fromEntries(ds.accounts.map((a) => [a.number, '2026-12-01'])), rows: [] }));
  await draw(true, true);
  expect(document.querySelector('[data-empty="pnl"]')).toBeNull();
  const box = () => document.querySelector('[data-scope-summary]')!;
  expect(box().getAttribute('data-scope-summary')).toBe('combined');
  expect(document.querySelector('[data-summary-view]')).not.toBeNull();
  // the pills are letters with the full names for screen readers (owner 2026-12-25); the tooltip says what a view shows
  const radios = () => Array.from(document.querySelectorAll<HTMLElement>('[data-summary-view] [role="radio"]'));
  expect(radios().map((r) => [r.textContent, r.getAttribute('aria-label'), r.hasAttribute('data-tips')])).toEqual([['C', 'Combined', true], ['S', 'Separate', true]]);
  document.documentElement.setAttribute('data-keys', '');
  await act(async () => radios()[1]!.focus());
  expect(document.querySelector('[data-pill-tip]')!.textContent).toBe('SeparateThe Fidelity cards, then the 401k cards, each with its own numbers');
  await act(async () => radios()[1]!.blur());
  expect(document.querySelector('[data-pill-tip]')).toBeNull();
  document.documentElement.removeAttribute('data-keys');
  const cards = Array.from(document.querySelectorAll('[data-combined-summary] [data-card]')).map((c) => c.getAttribute('data-card'));
  expect(cards).toEqual(['mix-balance', 'mix-accounts', 'mix-pnl', 'mix-income', 'mix-put-in', 'mix-allocation']);
  // every check the page does on its own numbers holds
  expect(document.querySelectorAll('[data-check="fail"]').length).toBe(0);
  // Invested first, its percent the same as Total return's (owner 2026-12-11)
  const mixRows = Array.from(document.querySelectorAll('[data-balance-head="mix"] [data-balance-facts] tr'));
  expect(mixRows.map((r) => r.children[0]!.textContent)).toEqual(['Invested', 'Total return', 'Growth', 'Dividends']);
  const [inv, ret] = mixRows.map((r) => r.children[1]!.textContent!) as [string, string];
  expect(inv).toMatch(/^\$[\d,]+\.\d\d \([+-]?\d+\.\d\d%\)$/);
  expect(inv.slice(inv.indexOf('('))).toBe(ret.slice(ret.indexOf('(')));
  expect(document.querySelectorAll('[data-check="ok"]').length).toBeGreaterThanOrEqual(5);
  expect(document.querySelectorAll('[data-how]').length).toBe(6);
  // the Accounts card: the two accounts and the 401k as a row, the total = 1525.50 + 800 + 176
  expect(document.querySelector('[data-mix-accounts]')!.textContent).toContain('$2,501.50');
  // the 401k is its own slice in Sector allocation; below: the cards that cannot be combined, Fidelity's without its Balance
  expect(document.querySelector('[data-card="mix-allocation"]')!.textContent).toContain('401k');
  expect(Array.from(document.querySelectorAll('[data-source-head] h2')).map((h) => h.textContent)).toEqual(['Fidelity', 'ADP 401k']);
  expect(document.querySelector('[data-summary] [data-card="balance"]')).toBeNull();
  expect(document.querySelector('[data-summary] [data-card="movers"]')).not.toBeNull();
  expect(document.querySelector('[data-adp-summary="rest"] [data-card="adp-contributions"]')).not.toBeNull();
  // X-ray on: the slices add up to the total of its own calculation; Tax treatment is about accounts, its switch is disabled
  const { LOOK, heldFunds } = await import('../app/look-through-feed');
  const ensure = LOOK.ensure;
  LOOK.ensure = async () => undefined;
  await act(async () => { LOOK.store.set({ loadedAt: Date.now(), asked: heldFunds(ds.positions), funds: {}, sectors: {}, fundTickers: [] }); setPrefs({ xray: true }); });
  const allocation = () => document.querySelector('[data-card="mix-allocation"]')!;
  const xraySwitch = () => allocation().querySelector<HTMLButtonElement>('[data-xray-switch] [role="switch"]')!;
  for (const key of ['sector', 'type']) {
    await act(async () => setPrefs({ allocTab: { 'mix-allocation': key } }));
    expect(allocation().querySelector('[data-xray-note]')).not.toBeNull();
    expect(allocation().querySelectorAll('[data-check="ok"]').length).toBe(1);
    expect(xraySwitch().disabled).toBe(false);
  }
  await act(async () => setPrefs({ allocTab: { 'mix-allocation': 'tax' } }));
  expect([xraySwitch().disabled, allocation().querySelector('[data-xray-note]'), allocation().querySelectorAll('[data-check="fail"]').length]).toEqual([true, null, 0]);
  await act(async () => { setPrefs({ xray: false, allocTab: {} }); LOOK.store.set(null); });
  LOOK.ensure = ensure;
  // Separate: Fidelity first, then ADP 401k, each as on its own page; the cards carry the names, no panel (owner 2026-12-06)
  await act(async () => (document.querySelector('[data-summary-view] [role="radio"]:nth-child(2)') as HTMLElement).click());
  expect(prefs.get().summaryView).toBe('separate');
  expect(box().getAttribute('data-scope-summary')).toBe('separate');
  expect(document.querySelectorAll('[data-source-head]').length).toBe(0);
  expect(document.querySelector('[data-adp-summary]')).not.toBeNull();
  expect(document.querySelector('[data-summary] [data-card="balance"]')).not.toBeNull();
  // one source alone: its page, no switch
  await draw(true, false);
  expect(box().getAttribute('data-scope-summary')).toBe('fidelity');
  expect(document.querySelector('[data-summary-view]')).toBeNull();
  await draw(false, true);
  expect(box().getAttribute('data-scope-summary')).toBe('k401');
  expect(document.querySelector('[data-adp-summary] [data-card="adp-balance"]')).not.toBeNull();
  await act(async () => root.unmount());
  setPrefs({ summaryView: 'combined' });
});
