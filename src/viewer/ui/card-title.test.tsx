/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Every card title says what its card shows (owner 2026-12-22): a tap opens the tooltip, a second one closes it
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const media = (phone: boolean) => { (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: phone && q === '(max-width: 639.98px)', addEventListener() {}, removeEventListener() {} }); (globalThis as unknown as { matchMedia: unknown }).matchMedia = window.matchMedia; };
const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
async function render(node: React.ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(node));
  return { act, unmount: () => act(async () => root.unmount()), click: (el: Element) => act(async () => (el as HTMLElement).click()) };
}

test('a tap on a card title opens its tooltip, a second tap and Esc close it', async () => {
  const { CardTitle } = await import('./CardHead');
  const r = await render(<CardTitle title="TWR" hint="What it shows" />);
  const title = q('h2 button')!;
  expect(q('[role=tooltip]')).toBeNull();
  await r.click(title);
  expect(q('[role=tooltip]')!.textContent).toBe('What it shows');
  expect(title.getAttribute('aria-describedby')).toBe(q('[role=tooltip]')!.id);
  await r.click(title);
  expect(q('[role=tooltip]')).toBeNull();
  await r.click(title);
  await r.act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(q('[role=tooltip]')).toBeNull();
  await r.unmount();
});
