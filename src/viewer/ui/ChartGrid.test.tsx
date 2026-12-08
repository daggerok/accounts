/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The shared parts of the charts: the grid draws the value lines, the date lines, the plot and the edge dates in that
// order; the tooltip stays inside the chart
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

async function render(node: React.ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(node));
  return () => act(async () => root.unmount());
}

test('the grid: value lines, date lines, the plot, then the first and the last date at the plot edges', async () => {
  const { ChartGrid } = await import('./ChartGrid');
  const { chartFrame } = await import('../app/chart-frame');
  const dates = ['2026-01-02', '2026-01-05', '2026-01-06'];
  const frame = chartFrame({ values: [100, 110, 120], at: [0, 0.5, 1], width: 600, height: 220, label: (v) => `$${v}`, lastDate: 'Jan 6, 2026' });
  const x = (i: number) => frame.pad.l + (i / 2) * frame.w;
  const unmount = await render(
    <svg><ChartGrid frame={frame} width={600} height={220} x={x} dates={dates} label={(v) => `$${v}`}><path data-plot d="M0,0" /></ChartGrid></svg>,
  );
  const parts = Array.from(document.querySelector('svg')!.children).map((el) =>
    el.querySelector('[data-level]') ? 'level' : el.querySelector('[data-column]') ? 'column' : el.hasAttribute('data-plot') ? 'plot' : el.hasAttribute('data-first-date') ? 'first' : el.hasAttribute('data-last-date') ? 'last' : el.tagName);
  expect(parts).toEqual(['level', 'level', 'level', 'level', 'level', 'column', 'plot', 'first', 'last']);
  expect(Array.from(document.querySelectorAll('[data-level]')).map((t) => t.textContent)).toEqual(['$120', '$115', '$110', '$105', '$100']);
  expect(document.querySelector('[data-last-date]')!.getAttribute('x')).toBe(String(frame.pad.l + frame.w));
  await unmount();
});

test('the tooltip starts 90 px left of the crosshair and stays inside the chart', async () => {
  const { ChartTip } = await import('./ChartTip');
  const left = async (at: number) => {
    const unmount = await render(<ChartTip at={at} width={600}>tip</ChartTip>);
    const value = document.querySelector<HTMLElement>('[data-chart-tip]')!.style.left;
    await unmount();
    return value;
  };
  expect(await left(20)).toBe('0px');
  expect(await left(300)).toBe('210px');
  expect(await left(590)).toBe('410px');
});
