/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Summary Accounts card as a table (owner 2026-12-08): Account Value Daily Total β, every account with both gains,
// the Grand total of the shown accounts at the bottom; one account alone: no total line. The Balance card carries Total
// G/L under Today. Made-up data only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { ROWS, SIDEBAR } from '../../shared/fixtures/grid';
import { buildDataset } from '../../shared/parse';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the Accounts table: two accounts, then their Total; Daily and Total on every line; Total G/L on the Balance card', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Summary } = await import('./Summary');
  const { totalsOf } = await import('../app/derive');
  const { maskAccount, usd } = await import('../app/format');
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-02T21:00:00.000Z' });
  expect(ds.accounts.length).toBe(2);
  ds.betas = { AAAA: { beta: 1.5, source: 'stock5y', asOf: 't' }, BBBB: { beta: 1, source: 'etf3y', asOf: 't' } };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (accounts: typeof ds.accounts) => act(async () => root.render(<Summary ds={ds} accounts={accounts} title="All" today="2026-12-02" />));
  const rows = () => Array.from(document.querySelectorAll('[data-card="accounts"] [data-account-row]'));
  await draw(ds.accounts);
  // no row of column names (owner 2026-12-09: "remove it, not needed, overwhelming"): the head row is the title and the
  // sort options, each over its column (owner 2026-12-09: "lets implement our options as table headers")
  const head = document.querySelector('[data-card="accounts"] [data-accounts-head]')!;
  expect(document.querySelectorAll('[data-card="accounts"] h2').length).toBe(1);
  expect(head.querySelector('h2')!.textContent).toBe('Accounts');
  expect(head.textContent).not.toContain('Account Value Daily');
  expect(rows().map((r) => r.getAttribute('data-account-row'))).toEqual(['account', 'account', 'total']);
  const total = rows()[2]!;
  const sums = totalsOf(ds.accounts);
  expect(total.querySelector('[data-account-name]')!.textContent).toBe('Total 2 accounts');
  expect(total.textContent).toContain(usd(sums.balance));
  // an account: its name and the masked number after it (owner 2026-12-08: "Demo ROTH IRA ***2222")
  expect(Array.from(rows()[0]!.querySelectorAll('[data-account-name] > span > span')).map((x) => x.textContent)).toEqual([ds.accounts[0]!.name, maskAccount(ds.accounts[0]!.number)]);
  // a long name ends in … and the number stays whole
  expect(rows()[0]!.querySelector('[data-account-name] .truncate')!.textContent).toBe(ds.accounts[0]!.name);
  rows().forEach((r) => {
    expect(r.querySelector('[data-gl="day"]')!.textContent).toContain('Daily');
    expect(r.querySelector('[data-gl="total"]')!.textContent).toContain('Total');
  });
  // the $ and the (%) are two cells of their own; the unit the card is sorted by stands last, at the column's right edge
  // (owner 2026-12-17: "if we sort by $ then ... (+4.86%) +$3651.39"), only in the sorted column
  const { setPrefs } = await import('../app/prefs');
  const parts = (r: Element, gl: string) => Array.from(r.querySelectorAll(`[data-gl="${gl}"] [data-gl-part]`)).map((x) => x.textContent ?? '');
  const pctFirst = (xs: string[]) => xs.length === 2 && xs[0]!.startsWith('(') && !xs[1]!.startsWith('(');
  const usdFirst = (xs: string[]) => xs.length === 2 && !xs[0]!.startsWith('(') && xs[1]!.startsWith('(');
  await act(async () => setPrefs({ accountSort: 'value' }));
  rows().forEach((r) => { expect(usdFirst(parts(r, 'day'))).toBe(true); expect(usdFirst(parts(r, 'total'))).toBe(true); });
  await act(async () => setPrefs({ accountSort: 'todayUsd' }));
  rows().forEach((r) => { expect(pctFirst(parts(r, 'day'))).toBe(true); expect(usdFirst(parts(r, 'total'))).toBe(true); });
  await act(async () => setPrefs({ accountSort: 'totalUsd' }));
  rows().forEach((r) => { expect(usdFirst(parts(r, 'day'))).toBe(true); expect(pctFirst(parts(r, 'total'))).toBe(true); });
  await act(async () => setPrefs({ accountSort: 'mine' }));
  // the movers: % last by %, $ last by $
  const mover = () => Array.from(document.querySelectorAll('[data-card="movers"] [data-movers] tr[data-fit-row]')[0]!.querySelectorAll('[data-gl-part]')).map((x) => x.textContent ?? '');
  await act(async () => setPrefs({ moversBy: 'pct' }));
  expect(usdFirst(mover())).toBe(true);
  await act(async () => setPrefs({ moversBy: 'usd' }));
  expect(pctFirst(mover())).toBe(true);
  await act(async () => setPrefs({ moversBy: 'pct' }));
  // the Balance card: Total G/L in the facts on the right, right under Total return, with the sums' dollars
  const lines = Array.from(document.querySelectorAll('[data-card="balance"] tr')).map((tr) => tr.textContent ?? '');
  const ret = lines.findIndex((l) => l.startsWith('Total return'));
  expect(lines[ret + 1]).toContain('Total G/L');
  expect(lines[ret + 1]).toContain(usd(Math.abs(sums.totalGl)));
  expect(lines.some((l) => l.endsWith('Total G/L'))).toBe(false);
  // every line has its beta, the grand total too: over all the shown positions, a button to the breakdown like an account's
  expect(rows().map((r) => !!r.querySelector('[data-beta-cell] [data-beta-button]'))).toEqual([true, true, true]);
  // made-up: one account holds cash 25.50 at 0 and AAAA 1000 at 1.5 (its beta 1500 / 1025.50 = 1.46), the other BBBB 800
  // at 1; the grand total weighs each account's beta by its value: (1525.50 x 1.46 + 800 x 1) / 2325.50 = 1.30
  expect(total.querySelector('[data-beta-cell]')!.textContent).toContain('1.30');
  expect(rows()[0]!.querySelector('[data-beta-cell]')!.textContent).toContain('1.46');
  await draw(ds.accounts.slice(0, 1));
  expect(rows().map((r) => r.getAttribute('data-account-row'))).toEqual(['account']);
  await act(async () => root.unmount());
});

test('headColumns: each sort option over the column it sorts, left to right; the name column always', async () => {
  const { headColumns } = await import('./AccountRow');
  const { ACCOUNT_SORTS } = await import('../app/account-order');
  expect(headColumns(ACCOUNT_SORTS)).toEqual([
    { column: 'name', items: ['mine'] },
    { column: 'value', items: ['value'] },
    { column: 'daily', items: ['todayUsd', 'todayPct'] },
    { column: 'total', items: ['totalUsd', 'totalPct'] },
    { column: 'beta', items: ['beta'] },
  ]);
  // every option placed once, none lost
  expect(headColumns(ACCOUNT_SORTS).flatMap((c) => c.items).sort()).toEqual(ACCOUNT_SORTS.slice().sort());
  expect(headColumns(['beta'])).toEqual([{ column: 'name', items: [] }, { column: 'beta', items: ['beta'] }]);
});

// The head only moved the options (owner 2026-12-09: "sort logic should not be changed"): every option, clicked in the
// head, orders the rows exactly as on main before the move. Made-up accounts: two of the fixture and a third, values
// picked so the seven options give different orders
test('the column heads: one choice of one, one Tab stop, the arrows walk them; each option orders the rows as before', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Summary } = await import('./Summary');
  const { setPrefs, prefs } = await import('../app/prefs');
  const { sortAccounts } = await import('../app/account-order');
  const { accountBetas, summaryBase } = await import('../app/summary');
  const ds = buildDataset({ rows: ROWS, sidebar: SIDEBAR, asOf: null, builtAt: '2026-12-02T21:00:00.000Z' });
  ds.betas = { AAAA: { beta: 1.5, source: 'stock5y', asOf: 't' }, BBBB: { beta: 1, source: 'etf3y', asOf: 't' } };
  const third = { ...ds.accounts[1]!, name: 'Demo Three', number: 'Z30000003', balance: 700, todayGl: 20, todayGlPct: 0.6, totalGl: -50, totalGlPct: 20 };
  const accounts = [...ds.accounts, third];
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Summary ds={ds} accounts={accounts} title="All" today="2026-12-02" />));
  const head = document.querySelector<HTMLElement>('[data-card="accounts"] [data-accounts-head]')!;
  expect(head.getAttribute('role')).toBe('radiogroup');
  const radios = () => Array.from(head.querySelectorAll<HTMLButtonElement>('[role=radio]'));
  // each option in its column head, in the order of the old pill row
  expect(Array.from(head.querySelectorAll('[data-head-column]')).map((c) => [c.getAttribute('data-head-column'), Array.from(c.querySelectorAll('[role=radio]')).map((b) => b.getAttribute('aria-label'))])).toEqual([
    ['name', ['My order']], ['value', ['Value']], ['daily', ["Today's $", "Today's %"]], ['total', ['Total $', 'Total %']], ['beta', ['β']],
  ]);
  const names = () => Array.from(document.querySelectorAll('[data-card="accounts"] [data-account-row="account"] [data-account-name] .truncate')).map((x) => x.textContent);
  // My order says My on a narrow card, its full name from 38rem of the card's width (owner 2026-12-10: "My if there are no space")
  const mine = head.querySelector('[data-head-column="name"] [role=radio]')!;
  expect(Array.from(mine.querySelectorAll('span')).map((x) => [x.textContent, x.className])).toEqual([['My', '@min-[38rem]:hidden'], ['My order', 'hidden @min-[38rem]:inline']]);
  // the orders main gives for these accounts (sortAccounts untouched); the name of each option as its head says it
  const expected: Record<string, string[]> = {
    'My order': ['Joint', 'ROTH IRA', 'Demo Three'],
    Value: ['Joint', 'ROTH IRA', 'Demo Three'],
    "Today's $": ['Demo Three', 'Joint', 'ROTH IRA'],
    "Today's %": ['Joint', 'Demo Three', 'ROTH IRA'],
    'Total $': ['Joint', 'Demo Three', 'ROTH IRA'],
    'Total %': ['Demo Three', 'Joint', 'ROTH IRA'],
    β: ['Joint', 'ROTH IRA', 'Demo Three'],
  };
  const betas = accountBetas(summaryBase(ds, accounts).ps, accounts, ds.betas);
  for (const b of radios()) {
    await act(async () => b.click());
    const key = prefs.get().accountSort;
    expect(radios().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.getAttribute('aria-label'))).toEqual([b.getAttribute('aria-label')]);
    expect(names()).toEqual(expected[b.getAttribute('aria-label')!]!);
    expect(names()).toEqual(sortAccounts(accounts, key, (n) => betas.get(n)?.beta ?? undefined).map((a) => a.name));
    // one Tab stop: the chosen option
    expect(radios().filter((r) => r.tabIndex === 0)).toEqual([b]);
  }
  // the arrows walk across the column heads: from β the next is My order, back from it β again
  await act(async () => { radios()[6]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
  expect(prefs.get().accountSort).toBe('mine');
  await act(async () => { radios()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
  expect(prefs.get().accountSort).toBe('beta');
  // and from β back over the Total head: Total %
  await act(async () => { radios()[6]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
  expect(prefs.get().accountSort).toBe('totalPct');
  setPrefs({ accountSort: 'mine' });
  await act(async () => root.unmount());
});
