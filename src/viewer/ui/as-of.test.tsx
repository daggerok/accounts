/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// "As of" of the tabs panel: a mouse reads its `title`, a touch screen taps it for the drawn tooltip. Every date is made up
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => { GlobalRegistrator.unregister(); });

const TIP = 'Fidelity: Dec 20\nADP 401k: Dec 21';

const draw = async (touch: boolean) => {
  (window as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: q === '(hover: none)' && touch, media: q, addEventListener() {}, removeEventListener() {} });
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { AsOf } = await import('./AsOf');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<AsOf text="As of Dec 20" tip={TIP} late />); });
  return { act, root, el: document.querySelector<HTMLElement>('[data-scope-title]')! };
};

test('a mouse screen: the words with their title, amber when late, nothing drawn on a click', async () => {
  const { act, root, el } = await draw(false);
  expect(el.tagName).toBe('SPAN');
  expect(el.title).toBe(TIP);
  expect(el.className.split(' ')).toContain('text-warn');
  await act(async () => { el.click(); });
  expect(document.querySelector('[data-asof-tip]')).toBeNull();
  await act(async () => { root.unmount(); });
});

test('a touch screen: a tap shows the tooltip, a press elsewhere closes it', async () => {
  const { act, root, el } = await draw(true);
  expect(el.tagName).toBe('BUTTON');
  await act(async () => { el.click(); });
  expect(document.querySelector('[data-asof-tip]')!.textContent).toBe(TIP);
  await act(async () => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  expect(document.querySelector('[data-asof-tip]')).toBeNull();
  await act(async () => { root.unmount(); });
});
