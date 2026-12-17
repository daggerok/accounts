/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The parameters of a named rule in its line (plan composable-screener, step 3): presets as pills with a greyed one, an optional number
// that turns on with its value and off by removing its key, a choice with a greyed pill
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { FilterParams } from '../../shared/filter-tree';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1238/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

async function draw(key: string, index: number, params: FilterParams) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ParamControl } = await import('./ParamControl');
  const { namedRules } = await import('../app/screen-predicates');
  const def = namedRules().find((r) => r.key === key)!.params[index]!;
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const seen: FilterParams[] = [];
  await act(async () => root.render(<ParamControl def={def} params={params} onChange={(p) => seen.push(p)} />));
  return { act, seen, unmount: () => act(async () => root.unmount()) };
}

test('presets: 10y 25y 50y, 50y greyed with its reason and ignored; a preset sets the number', async () => {
  const { act, seen, unmount } = await draw('dividend_growth', 0, { minConsecutiveYears: 10 });
  const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]'));
  expect(pills.map((b) => b.textContent)).toEqual(['10y', '25y', '50y']);
  expect(pills[2]!.title).toBe('Needs 60 years of dividends from Stocks: later');
  await act(async () => pills[2]!.click());
  expect(seen).toEqual([]);
  await act(async () => pills[1]!.click());
  expect(seen).toEqual([{ minConsecutiveYears: 25 }]);
  expect(document.querySelector<HTMLInputElement>('input[type=number]')!.value).toBe('10');
  await unmount();
});

test('an optional number: the check turns it on with its value, off removes the key', async () => {
  const on = await draw('dividend_growth', 1, { minConsecutiveYears: 10 });
  expect(document.querySelector<HTMLInputElement>('input[type=number]')!.disabled).toBe(true);
  await on.act(async () => document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
  expect(on.seen).toEqual([{ minConsecutiveYears: 10, minGrowth5YPct: 5 }]);
  await on.unmount();
  const off = await draw('dividend_growth', 2, { minConsecutiveYears: 10, maxPayoutRatioPct: 75 });
  expect(document.querySelector<HTMLInputElement>('input[type=number]')!.value).toBe('75');
  await off.act(async () => document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
  expect(off.seen).toEqual([{ minConsecutiveYears: 10 }]);
  await off.unmount();
});

test('a choice: swings is greyed with its reason', async () => {
  const { act, seen, unmount } = await draw('uptrend_hh_hl', 1, { basis: 'candles' });
  const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]'));
  expect(pills.map((b) => b.textContent)).toEqual(['candles', 'swings']);
  expect(pills[1]!.title).toBe('Needs the weekly bar files: later');
  await act(async () => pills[1]!.click());
  expect(seen).toEqual([]);
  await unmount();
});
