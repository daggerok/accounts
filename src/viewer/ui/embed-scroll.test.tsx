/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The scroll of the Stocks page in the window's frame (ui/useEmbedScroll.ts): taken only from the own frame and the Stocks
// site for the ticker asked, kept as one object while it does not change, a drag is asked of the page once per new place
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const PAGES = 'https://daggerok.github.io';
const scrollMsg = (top: number): Record<string, unknown> => ({ source: 'stocks-embed', ticker: 'ZZZQ', scroll: { top, height: 4000, clientHeight: 800 } });

test('the page scroll is read from the own frame only, and a drag is asked of the page', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useEmbedScroll } = await import('./useEmbedScroll');
  const sent: Array<[unknown, string]> = [];
  const fakeWin = { postMessage: (m: unknown, o: string) => { sent.push([m, o]); } };
  const ref = { current: { contentWindow: fakeWin } } as unknown as React.RefObject<HTMLIFrameElement | null>;
  let api: ReturnType<typeof useEmbedScroll>;
  function Probe({ on }: { on: boolean }) {
    api = useEmbedScroll(ref, 'src', 'ZZZQ', PAGES, on);
    return null;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const send = async (data: unknown, origin = PAGES, source: unknown = fakeWin) => {
    await act(async () => { window.dispatchEvent(Object.assign(new Event('message'), { data, origin, source })); });
  };
  await act(async () => root.render(<Probe on />));
  expect(api!.page.get()).toBeNull();
  api!.scrollTo(100);
  expect(sent).toEqual([]);
  await send(scrollMsg(0));
  expect(api!.page.get()).toEqual({ top: 0, height: 4000, clientHeight: 800 });
  const first = api!.page.get();
  await send(scrollMsg(0));
  expect(api!.page.get()).toBe(first);
  await send(scrollMsg(50), PAGES, {});
  await send(scrollMsg(50), 'https://evil.example');
  expect(api!.page.get()!.top).toBe(0);
  api!.scrollTo(1200.4);
  expect(sent).toEqual([[{ source: 'stocks-host', ticker: 'ZZZQ', scroll: 1200 }, PAGES]]);
  api!.scrollTo(0);
  expect(sent.length).toBe(1);
  await send({ source: 'stocks-embed', ticker: 'QQQZ', tabs: [], hosted: false });
  expect(api!.page.get()).toBeNull();
  await act(async () => root.render(<Probe on={false} />));
  await send(scrollMsg(10));
  expect(api!.page.get()).toBeNull();
  await act(async () => root.unmount());
});
