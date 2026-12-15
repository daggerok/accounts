/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A TR cell of Positions (plan personal-perf-columns section 11, UI tests): a number in its colour with the start day in
// the tooltip, "--" with the reason when there is none. Made-up data only (ticker DEMO, account A)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { setPrefs } from '../app/prefs';
import type { Position } from '../../shared/model';
import type { Txn } from '../../shared/transactions';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const tx = (p: Partial<Txn>): Txn => ({ account: 'A', date: '', mnemonic: '', cat: '', sub: '', dir: '', symbol: 'DEMO', qty: 0, net: 0, desc: '', cancelled: false, ...p });
const rows = [tx({ date: '2026-04-14', cat: 'TR', sub: 'BY', mnemonic: 'BOT', qty: 10, net: -1000, price: 100 }), tx({ date: '2026-09-15', cat: 'DV', sub: 'VP', mnemonic: 'DIV', net: 12 })];
const position = (quantity: number): Position => ({ account: 'A', kind: 'position', symbol: 'DEMO', description: 'DEMO FUND', quantity, currentValue: 1100, fields: {} });

test('an ok cell shows the percent in its colour with the start day; a cell without a number shows -- and why', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TrCell } = await import('./TrCell');
  const { trIndex, withTr } = await import('../app/total-return');
  const [ok, short] = withTr([position(10), position(11)], trIndex(rows), () => new Set(['A']), ['All'], '2026-12-14', () => null);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<div>
    <span data-cell="pct"><TrCell p={ok!} period="All" unit="pct" /></span>
    <span data-cell="usd"><TrCell p={ok!} period="All" unit="usd" /></span>
    <span data-cell="qty"><TrCell p={short!} period="All" unit="pct" /></span>
  </div>));
  const pct = document.querySelector('[data-cell="pct"] span')!;
  expect(pct.textContent).toBe('+11.20%');
  expect(pct.className).toBe('gain');
  expect(pct.getAttribute('title')).toContain('Apr-14-2026');
  expect(pct.getAttribute('title')).toContain('+$112.00');
  expect(document.querySelector('[data-cell="usd"] span')!.textContent).toBe('+$112.00');
  const qty = document.querySelector('[data-cell="qty"] span')!;
  expect(qty.textContent).toBe('--');
  expect(qty.getAttribute('title')).toBe('the transactions do not add up to the shares held: the next transactions read usually fixes it');
  await act(async () => root.unmount());
});

// plan tr-mergers-link test U1: made-up old security (cusip 000000000) merged into DEMO
const OLD = '000000000';
const merOut = (net: number): Txn => tx({ symbol: '', cusip: OLD, date: '2026-06-01', cat: 'IA', sub: 'MR', mnemonic: 'MER', qty: -10, net, desc: `MERGER MER PAYOUT #REORCM0000000000000 DEMOOLD INC EXCHANGED FOR 0.8 SHARES ... (${OLD}) (Cash)` });
const merIn = tx({ cusip: '111111111', date: '2026-06-01', cat: 'IA', sub: 'MR', mnemonic: 'MER', qty: 8, desc: `MERGER MER FROM ${OLD}#REOR M0000000000001 DEMO INC (DEMO) (Cash)` });
const merged = [
  tx({ symbol: '', cusip: OLD, date: '2026-01-05', cat: 'IA', sub: 'BY', qty: 10, net: -1000 }),
  tx({ symbol: '', cusip: OLD, date: '2026-03-10', cat: 'DV', sub: 'VP', mnemonic: 'DIV', net: 20 }),
  merOut(100),
  merIn,
];

test('a carried merger shows its number and names the earlier shares; a fresh one shows -- and the merger words', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TrCell } = await import('./TrCell');
  const { trIndex, withTr } = await import('../app/total-return');
  const p = { ...position(8), currentValue: 1200 };
  const [carried] = withTr([p], trIndex(merged), () => new Set(['A']), ['All'], '2026-12-14', () => null);
  const [fresh] = withTr([p], trIndex([merOut(100), merIn]), () => new Set(['A']), ['All'], '2026-12-14', () => null);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<div>
    <span data-cell="carried"><TrCell p={carried!} period="All" unit="usd" /></span>
    <span data-cell="fresh"><TrCell p={fresh!} period="All" unit="usd" /></span>
  </div>));
  const c = document.querySelector('[data-cell="carried"] span')!;
  expect(c.textContent).toBe('+$320.00');
  ['Jan-05-2026', 'CUSIP 000000000', 'Jun-01-2026'].forEach((x) => expect(c.getAttribute('title')).toContain(x));
  const f = document.querySelector('[data-cell="fresh"] span')!;
  expect(f.textContent).toBe('--');
  expect(f.getAttribute('title')).toBe('shares came from a merger on Jun-01-2026, and the buys of the earlier shares are not all in your transactions: the count will start that day, once its closing price is read');
  await act(async () => root.unmount());
});

// plan personal-perf-columns section 11, PR 4: an account off in the TR check marks its numbers with ≈, never its --
test('a cell of an account that does not add up starts with ≈ and its tooltip says by how much', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TrCell } = await import('./TrCell');
  const { trIndex, withTr } = await import('../app/total-return');
  const [ok, short] = withTr([position(10), position(11)], trIndex(rows), () => new Set(['A']), ['All'], '2026-12-14', () => null);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<div>
    <span data-cell="off"><TrCell p={ok!} period="All" unit="pct" off={-35} /></span>
    <span data-cell="none"><TrCell p={short!} period="All" unit="usd" off={-35} /></span>
  </div>));
  const off = document.querySelector('[data-cell="off"] span')!;
  expect(off.textContent).toBe('≈ +11.20%');
  expect(off.getAttribute('title')).toContain('off by -$35.00; the TR check card of Summary is hidden by default, turn it on with Show TR check in Settings');
  expect(off.getAttribute('title')).not.toContain('see TR check on Summary');
  await act(async () => setPrefs({ trCheck: true }));
  expect(document.querySelector('[data-cell="off"] span')!.getAttribute('title')).toContain('off by -$35.00, see TR check on Summary');
  await act(async () => setPrefs({ trCheck: false }));
  expect(document.querySelector('[data-cell="none"] span')!.textContent).toBe('--');
  await act(async () => root.unmount());
});
