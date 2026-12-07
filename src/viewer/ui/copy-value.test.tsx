/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a DRIP number shows its sign and copies only the value on a click', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { DripValue } = await import('./Drip');
  const copied: string[] = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => { copied.push(s); } } });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<><DripValue value={0.029} as="shares" /><DripValue value={1.01} as="usd" /><DripValue value={-0.759} as="shares" /><DripValue value={-39.7} as="usd" /><DripValue value={12.61} as="usd" min /></>); });
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-copy-value]'));
  expect(buttons.map((b) => b.textContent)).toEqual(['+0.029', '+$1.01', '-0.759', '-$39.70', '$12.61']);
  // the minus already buys: green, like before
  expect(buttons.map((b) => b.classList.contains('gain'))).toEqual([false, false, true, true, false]);
  for (const b of buttons) await act(async () => { b.click(); });
  expect(copied).toEqual(['0.029', '1.01', '0.759', '39.70', '12.61']);
  expect(buttons[0]!.classList.contains('copied')).toBe(true);
  await act(async () => { root.unmount(); });
});
