/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Each chart fills its area with its own gradient (owner 2026-12-05: "why green on edge but red in area?": with one
// gradient id on the page, the 401k chart took the red fill of the Fidelity chart drawn before it)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('two charts on a page, one down and one up: each area points at its own gradient in its own colour', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { LineChart } = await import('./LineChart');
  const points = [{ date: '2026-01-02', value: 100 }, { date: '2026-01-05', value: 110 }, { date: '2026-01-06', value: 120 }];
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<><LineChart points={points} up={false} /><LineChart points={points} up /></>));
  const fills = Array.from(document.querySelectorAll<SVGPathElement>('path[data-fill]')).map((p) => p.getAttribute('fill')!);
  expect(fills.length).toBe(2);
  expect(new Set(fills).size).toBe(2);
  const colourOf = (fill: string) => document.getElementById(fill.slice(5, -1))!.querySelector('stop')!.getAttribute('stop-color');
  expect(fills.map(colourOf)).toEqual(['var(--loss)', 'var(--gain)']);
  await act(async () => root.unmount());
});
