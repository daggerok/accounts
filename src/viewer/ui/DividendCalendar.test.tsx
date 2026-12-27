/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Dividend calendar page on made-up data (account Demo, tail 1111): bars by status, the month calendar, the list, the filter, the arrows
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1241/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); });
  GlobalRegistrator.unregister();
});

const demo: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: demo.number, kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, securityType: 'Equity', ...extra });
const ds = { version: 1, builtAt: 't', asOf: null, accounts: [demo], positions: [
  pos('AAAA', { quantity: 10, dividendAmount: 1, paymentFrequency: 'Quarterly', exDate: '2026-12-23', payDate: '2026-12-30', lastPrice: 100, currentValue: 1000, estAnnualIncome: 40 }),
  pos('BBBB', { quantity: 100, paymentFrequency: 'Monthly', payDate: '2027-01-05', currentValue: 2000, estAnnualIncome: 120 }),
] } as unknown as Dataset;
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const click = async (el: HTMLElement) => { const { act } = await import('react'); await act(async () => el.click()); };

async function draw(extra: Record<string, string> = {}) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs } = await import('../app/prefs');
  const { DividendCalendar } = await import('./DividendCalendar');
  roots.splice(0).forEach((r) => r.unmount());
  await act(async () => { setPrefs({ allocTab: extra }); });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<DividendCalendar ds={ds} accounts={[demo]} store={null} today="2026-12-21" />));
}

test('left stats, the bars of twelve months and the tile of the declared payment on its day', async () => {
  await draw();
  expect(q('[data-div-stat="cal-annual"]')!.textContent).toContain('$160.00');
  expect(q('[data-div-stat="cal-monthly"]')!.textContent).toContain('$13.33');
  expect(document.querySelectorAll('[data-month-bars="cal-year"] [data-month]').length).toBe(12);
  expect(q('[data-month="2026-12"] [data-part="declared"]')).not.toBeNull();
  expect(q('[data-month="2027-01"] [data-part="estimated"]')).not.toBeNull();
  const tile = q('[data-day="2026-12-30"] [data-tile="AAAA"]')!;
  expect(tile.getAttribute('data-status')).toBe('declared');
  expect(tile.textContent).toContain('$10.00');
  expect(tile.textContent).toContain('Demo AAAA');
  expect(q('[data-day="2026-12-30"]')!.textContent).toContain('$10.00');
});

test('the month arrow opens the next month, the period arrow moves the year, the list shows the payments as rows', async () => {
  await draw();
  await click(q('[data-stepper="cal-month"] [data-step="next"]')!);
  expect(q('[data-day="2027-01-05"] [data-tile="BBBB"]')!.getAttribute('data-status')).toBe('estimated');
  await click(Array.from(document.querySelectorAll<HTMLElement>('[data-card="cal-month"] button')).find((b) => b.textContent === 'List')!);
  expect(Array.from(document.querySelectorAll('[data-cal-list] tbody tr')).map((r) => r.getAttribute('data-row-key'))).toEqual(['2027-01-05BBBBestimatedRegular']);
  await click(q('[data-stepper="cal-period"] [data-step="next"]')!);
  expect(q('[data-month-bars="cal-year"] [data-month]')!.getAttribute('data-month')).toBe('2027-01');
});

test('the Status filter keeps only the chosen status', async () => {
  await draw({ 'cal-status': 'declared' });
  expect(q('[data-tile="AAAA"]')).not.toBeNull();
  expect(q('[data-tile="BBBB"]')).toBeNull();
  expect(q('[data-month="2027-01"] [data-part="estimated"]')).toBeNull();
});

test('Dividend income and Dividend calendar stand in one stretched row', async () => {
  await draw();
  const row = q('[data-cal-top]')!;
  expect(row.className).toContain('items-stretch');
  ['cal-stats', 'cal-year'].forEach((id) => {
    const card = q(`[data-card="${id}"]`)!;
    expect(card.parentElement!.parentElement).toBe(row);
    expect(card.className).toContain('flex-1');
  });
});

test('the ex date is a mark of its own on its day, adds no money and stays under a Status filter', async () => {
  await draw({ 'cal-status': 'estimated' });
  const day = q('[data-day="2026-12-23"]')!;
  expect(day.querySelector('[data-ex="AAAA"]')!.textContent).toContain('Ex-date');
  expect(day.textContent).not.toContain('$');
  expect(q('[data-cal-legend]')!.textContent).toContain('Ex-date');
});

test('a phone gets the compact month: days as buttons with sum and marks, the tapped day listed under it', async () => {
  const wide = window.matchMedia;
  window.matchMedia = ((query: string) => ({ matches: query === '(max-width: 639.98px)', addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  try {
    await draw();
    expect(q('[data-cal-grid]')).toBeNull();
    const day = q('button[data-day="2026-12-30"]')!;
    expect(day.querySelector('[data-day-sum]')!.textContent).toBe('$10');
    expect(day.querySelector('[data-mark="declared"]')).not.toBeNull();
    expect(q('button[data-day="2026-12-23"] [data-mark="ex"]')).not.toBeNull();
    // today (Dec 21) has nothing: the next marked day is listed
    expect(q('[data-cal-day-list]')!.getAttribute('data-cal-day-list')).toBe('2026-12-23');
    await click(day);
    expect(day.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-cal-day-list] [data-pay="AAAA"]')!.textContent).toContain('$10.00');
    await click(q('button[data-day="2026-12-02"]')!);
    expect(q('[data-cal-day-list]')!.textContent).toContain('No payments on this day');
    await click(q('[data-stepper="cal-month"] [data-step="next"]')!);
    expect(q('[data-cal-day-list]')!.getAttribute('data-cal-day-list')).toBe('2027-01-05');
  } finally { window.matchMedia = wide; }
});

test('Type and Frequency filter the bars, the month, the list and the sums; the line says it and clears it', async () => {
  const { act } = await import('react');
  const { dividendHistory } = await import('../app/data');
  const { prefs } = await import('../app/prefs');
  const group = (name: string) => q(`[data-payout-filters] [role=radiogroup][aria-label="${name}"]`)!;
  const pick = (name: string, text: string) => click(Array.from(group(name).querySelectorAll<HTMLElement>('[role=radio]')).find((b) => b.textContent === text)!);
  dividendHistory.set({ version: 1, at: 't', symbols: { AAAA: [{ exDate: '2026-12-23', payDate: '2026-12-30', amount: 1, type: 'Special' }, { exDate: '', payDate: '2026-10-30', amount: 0.5, type: 'Regular' }] }, read: {}, tried: {} });
  try {
    await draw();
    expect(q('[data-filtered="year"]')!.textContent).toContain('No filter');
    expect(q('[data-filtered="month"]')).toBeNull();
    // the special is not stepped: the later quarters pay the regular 0.5 a share
    expect(q('[data-month="2027-01"] [data-part="estimated"]')).not.toBeNull();
    await pick('Type', 'Special');
    expect(prefs.get().allocTab['cal-type']).toBe('Special');
    expect(q('[data-tile="AAAA"]')!.getAttribute('data-type')).toBe('Special');
    expect(q('[data-tile="AAAA"]')!.getAttribute('title')).toContain('Type: Special');
    expect(q('[data-ex="AAAA"]')).not.toBeNull();
    expect(q('[data-month="2027-01"] [data-part]')).toBeNull();
    expect(q('[data-div-stat="cal-to-receive"]')!.textContent).toContain('$10.00');
    expect(q('[data-filtered="year"]')!.textContent).toContain('Filtered: Special');
    expect(q('[data-filtered="month"]')!.textContent).toContain('1 of 1 payments');
    await pick('Frequency', 'Monthly');
    expect(q('[data-tile="AAAA"]')).toBeNull();
    expect(q('[data-ex="AAAA"]')).toBeNull();
    expect(q('[data-div-stat="cal-annual"]')!.textContent).toContain('$120.00');
    await click(q('[data-filtered="year"] button')!);
    expect([prefs.get().allocTab['cal-type'], prefs.get().allocTab['cal-frequency']]).toEqual(['all', 'all']);
    await click(Array.from(document.querySelectorAll<HTMLElement>('[data-card="cal-month"] button')).find((b) => b.textContent === 'List')!);
    const cells = Array.from(document.querySelectorAll('[data-cal-list] tbody tr td')).map((c) => c.textContent);
    expect(cells).toContain('Special');
    expect(cells).toContain('Quarterly');
  } finally { await act(async () => dividendHistory.set(null)); }
});
