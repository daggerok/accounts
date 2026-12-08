/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A switch of the language redraws words baked into memos (review finding RE1). Made-up data only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { AdpStore } from '../../shared/adp/mykplan';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1238/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const STORE: AdpStore = {
  version: 1, at: '2026-12-01T22:00:00Z', through: '2026-11-30',
  rows: [{ date: '2026-01-15', payDate: '2026-01-15', fund: 'F', type: 'Contribution - Employee Pre-tax 401k', kind: 'contribution', source: 'pretax', quantity: 5, price: 20, net: 100 }],
  balances: [{ date: '2026-01-31', fund: 'F', quantity: 5, price: 20, value: 100 }, { date: '2026-11-30', fund: 'F', quantity: 5, price: 22, value: 110 }],
};

test('ADP Summary: the tax slice names follow a switch of the language', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { AdpSummary } = await import('./AdpSummary');
  const { setLang } = await import('../app/i18n');
  setLang('en');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<AdpSummary store={STORE} hidden={[]} today="2026-12-02" />));
  const text = () => document.querySelector('[data-card="adp-tax"]')!.textContent ?? '';
  expect(text()).toContain('Pre-tax');
  await act(async () => setLang('ru'));
  expect(text()).toContain('До налогов');
  expect(text()).not.toContain('Pre-tax');
  await act(async () => setLang('en'));
  await act(async () => root.unmount());
});
