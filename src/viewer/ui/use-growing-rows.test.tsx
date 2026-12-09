/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The growing table hook: a first part drawn, the next part when the end row comes into view, back to the first part
// (and the top of the box) when the reset key changes. Made-up row counts, a stubbed IntersectionObserver
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the first part, the next part when the end shows, the first part again on a new key', async () => {
  const { act, useRef } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useGrowingRows, MoreRow } = await import('./useGrowingRows');
  const { ACTIVITY_PAGE } = await import('../app/activity');
  const callbacks: Array<(seen: Array<{ isIntersecting: boolean }>) => void> = [];
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
    constructor(cb: (seen: Array<{ isIntersecting: boolean }>) => void) { callbacks.push(cb); }
    observe() {}
    disconnect() {}
  };
  let tops = 0;
  const total = ACTIVITY_PAGE * 2 + 50;
  function Table({ resetKey }: { resetKey: string }) {
    const box = useRef<HTMLDivElement>(null);
    const { drawn, more } = useGrowingRows(total, resetKey, box);
    if (box.current) box.current.scrollTo = (() => { tops += 1; }) as typeof box.current.scrollTo;
    return <div ref={box}><table><tbody>{drawn < total && <MoreRow rowRef={more} cols={3} drawn={drawn} total={total} />}</tbody></table><b data-drawn>{drawn}</b></div>;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const shown = () => document.querySelector('[data-drawn]')!.textContent;
  await act(async () => root.render(<Table resetKey="a" />));
  expect(shown()).toBe(String(ACTIVITY_PAGE));
  expect(document.querySelector('[data-more]')!.textContent).toContain(`${ACTIVITY_PAGE} of ${total} shown`);
  const fire = async (isIntersecting: boolean) => act(async () => callbacks[callbacks.length - 1]!([{ isIntersecting }]));
  await fire(false);
  expect(shown()).toBe(String(ACTIVITY_PAGE));
  await fire(true);
  expect(shown()).toBe(String(ACTIVITY_PAGE * 2));
  await fire(true);
  expect(shown()).toBe(String(total)); // the last part is cut at the total
  expect(document.querySelector('[data-more]')).toBeNull(); // nothing more to ask
  await act(async () => root.render(<Table resetKey="b" />));
  expect(shown()).toBe(String(ACTIVITY_PAGE));
  expect(tops).toBeGreaterThan(0);
  await act(async () => root.unmount());
});
