/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Phone fixes: when the tabs bring the open page into view again, the short month names, the switch's short name, the
// dates of a payout that never break, and the badge's room given back in the phone table
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the tabs reveal the open page again when a tab or a name changes, not otherwise', async () => {
  const { tabsRevealKey } = await import('./EdgeScrollRow');
  const key = tabsRevealKey('income', ['Summary', 'Income']);
  expect(tabsRevealKey('income', ['Summary', 'Income'])).toBe(key);
  expect(tabsRevealKey('income', ['Summary', 'Closed', 'Income'])).not.toBe(key);
  expect(tabsRevealKey('income', ['Сводка', 'Доход'])).not.toBe(key);
  expect(tabsRevealKey('summary', ['Summary', 'Income'])).not.toBe(key);
  expect(tabsRevealKey('income', ['Summary', 'Income'], true)).not.toBe(key);
});

test('the month under a bar has three letters and no dot, twelve different names', async () => {
  const { monthName } = await import('./MonthBars');
  const months = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}`);
  expect(months.map((m) => monthName(m, 'en'))).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  const ru = months.map((m) => monthName(m, 'ru'));
  expect(ru).toEqual(['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']);
  expect(new Set(ru).size).toBe(12);
});

test('the Positions switch has a short name on a phone', async () => {
  const { lastDayName } = await import('./PositionsHeadCard');
  expect(lastDayName(true)).toBe('Last day');
  expect(lastDayName(false)).toBe('Last trading day');
});

test('a payout row moves only whole pieces to the next line', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { PayoutLines } = await import('./PayoutLines');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<PayoutLines ticker="AAAA" note="5.59% / 4" ex="2027-01-05" pay="2027-01-12" />));
  const line = document.querySelector('[data-ex-pay]')!;
  expect(line.textContent).toBe('ex date: Jan-05-2027 pay date: Jan-12-2027');
  expect([...line.children].map((c) => c.className)).toEqual(['whitespace-nowrap', 'whitespace-nowrap']);
  expect(document.querySelector('[data-yield-note]')!.parentElement!.className).toContain('whitespace-nowrap');
  await act(async () => root.unmount());
});

test("the phone table takes the type badge's room back over the field's own style", () => {
  const css = readFileSync(join(__dirname, '../index.css'), 'utf8');
  expect(css).toContain('.pos-table.compact tr[data-filter-row] input{padding-left:.125rem!important}');
  expect(css).toContain('.pos-table.compact tr[data-filter-row] input:placeholder-shown{padding-right:.125rem!important}');
});
