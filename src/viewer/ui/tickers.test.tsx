/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A line of tickers has no commas, only space between the tickers (owner 2026-12-16). Every ticker is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Position } from '../../shared/model';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const pos = (symbol: string): Position => ({ account: 'T0000001', kind: 'position', symbol, description: `${symbol} DEMO`, quantity: 1, currentValue: 10, fields: {} });

test('tickers are one item each with no comma between them, a repeated ticker shows once', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Tickers } = await import('./Tickers');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Tickers ps={[pos('AAA'), pos('BBB'), pos('AAA'), pos('CCC')]} tone="loss" title="Near its 52-week low" />); });
  const box = document.querySelector('[data-tickers="loss"]')!;
  expect(box.textContent).not.toContain(',');
  expect(box.children.length).toBe(3);
  expect(Array.from(box.children).map((c) => c.textContent)).toEqual(['AAA', 'BBB', 'CCC']);
  await act(async () => { root.unmount(); });
});
