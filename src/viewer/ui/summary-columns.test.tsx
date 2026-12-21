/// <reference types="bun" />
/// <reference lib="esnext" />
// The Summary's columns hold the same cards whatever the height of one of them (made-up cards only)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const IDS = ['balance', 'movers', 'accounts', 'dividends', 'near52', 'income', 'allocation'];

test('three, two and one column: a short or tall Upcoming card moves nothing', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Placed, SummaryColumns } = await import('./SummaryColumns');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = async (tall: boolean, width: number) => {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    await act(async () => root.render(
      <SummaryColumns>{IDS.map((id) => <Placed key={id} id={id}><section data-card={id} style={{ height: id === 'dividends' && !tall ? 10 : 100 }} /></Placed>)}</SummaryColumns>,
    ));
    return Array.from(document.querySelectorAll('[data-summary-column]')).map((c) => Array.from(c.querySelectorAll('[data-card]')).map((e) => e.getAttribute('data-card')));
  };
  const wide = await draw(true, 1440);
  expect(wide).toEqual([['balance', 'movers'], ['accounts', 'dividends'], ['near52', 'income', 'allocation']]);
  expect(await draw(false, 1440)).toEqual(wide);
  expect(await draw(true, 900)).toEqual([['balance', 'movers', 'accounts', 'dividends'], ['near52', 'income', 'allocation']]);
  expect(await draw(false, 900)).toEqual([['balance', 'movers', 'accounts', 'dividends'], ['near52', 'income', 'allocation']]);
  expect(await draw(true, 400)).toEqual([IDS]);
});
