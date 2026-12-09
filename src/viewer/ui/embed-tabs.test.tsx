/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The sections of the Stocks ticker page in the window head (ui/useEmbedTabs.ts): the handshake is answered only to the
// own frame, from the Stocks site, for the ticker asked; the head pills show only once the page says it is hosted
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const PAGES = 'https://daggerok.github.io';
const msg = (over: Record<string, unknown>): Record<string, unknown> => ({ source: 'stocks-embed', ticker: 'ZZZQ', name: 'Made Up Markets, Inc.', tabs: [{ id: 'income', label: 'Income Statement' }, { id: 'dcf', label: 'DCF' }], active: 'dcf', hosted: false, ...over });

test('the head answers its own frame once, draws the pills once hosted, jumps, and ignores others', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useEmbedTabs } = await import('./useEmbedTabs');
  const { headTabs } = await import('../app/embed-tabs');
  const sent: Array<[unknown, string]> = [];
  const fakeWin = { postMessage: (m: unknown, o: string) => { sent.push([m, o]); } };
  const ref = { current: { contentWindow: fakeWin } } as unknown as React.RefObject<HTMLIFrameElement | null>;
  function Probe({ on }: { on: boolean }) {
    const { tabs, jump } = useEmbedTabs(ref, 'src', 'ZZZQ', PAGES, on);
    return (
      <>
        <div id="probe" data-n={headTabs(tabs).length} data-active={tabs?.active ?? ''} />
        <button id="jump" type="button" onClick={() => jump('income')} />
      </>
    );
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const probe = () => document.getElementById('probe')!;
  const send = async (data: unknown, origin = PAGES, source: unknown = fakeWin) => {
    await act(async () => { window.dispatchEvent(Object.assign(new Event('message'), { data, origin, source })); });
  };
  await act(async () => root.render(<Probe on />));
  expect(probe().dataset.n).toBe('0');
  expect(sent).toEqual([]);
  // the page says its tabs, not yet hosted: the head answers "I draw the head" to the Stocks site only, draws nothing yet
  await send(msg({}));
  expect(sent).toEqual([[{ source: 'stocks-host', ticker: 'ZZZQ', head: 'tabs', top: 'scroll', bars: 'host' }, PAGES]]);
  expect(probe().dataset.n).toBe('0');
  // hosted: the pills show, no second answer
  await send(msg({ hosted: true }));
  expect(sent.length).toBe(1);
  expect(probe().dataset.n).toBe('2');
  expect(probe().dataset.active).toBe('dcf');
  // a click asks the page to jump and marks the pill at once
  await act(async () => { document.getElementById('jump')!.click(); });
  expect(sent[1]).toEqual([{ source: 'stocks-host', ticker: 'ZZZQ', tab: 'income' }, PAGES]);
  expect(probe().dataset.active).toBe('income');
  // another window or another origin: nothing changes
  await send(msg({ hosted: true, active: 'dcf' }), PAGES, {});
  await send(msg({ hosted: true, active: 'dcf' }), 'https://evil.example');
  expect(probe().dataset.active).toBe('income');
  expect(sent.length).toBe(2);
  // a company opened inside the page: the head strip goes away, no answer
  await send(msg({ ticker: 'QQQZ' }));
  expect(probe().dataset.n).toBe('0');
  expect(sent.length).toBe(2);
  // off: nothing is heard
  await act(async () => root.render(<Probe on={false} />));
  await send(msg({ hosted: true }));
  expect(probe().dataset.n).toBe('0');
  expect(sent.length).toBe(2);
  await act(async () => root.unmount());
});
