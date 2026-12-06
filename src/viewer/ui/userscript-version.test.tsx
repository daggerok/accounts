/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The installed script's mark on the page (owner 2026-12-05: "why I see script not on all refreshes but only if I click on
// home page"): a mark put after the first draw but before the watcher starts is not lost
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('the script mark is seen when it comes between the first draw and the watcher, and when it comes later', async () => {
  const { act, useLayoutEffect } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useUserscriptVersion } = await import('./useUserscriptVersion');
  delete document.documentElement.dataset.accountsUserscript;
  // a layout effect of a child runs after the first draw and before the parent's watcher (a passive effect) starts:
  // the moment the script's mark used to be missed
  const Mark = ({ v }: { v: string }) => { useLayoutEffect(() => { document.documentElement.dataset.accountsUserscript = v; }, [v]); return null; };
  const Shown = () => { const version = useUserscriptVersion(); return <><span id="v">{version ?? 'none'}</span><Mark v="0.1.102" /></>; };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Shown />); });
  expect(document.getElementById('v')!.textContent).toBe('0.1.102');
  // a mark that changes later (a newer script after a reload of the script) is followed by the watcher
  await act(async () => { document.documentElement.dataset.accountsUserscript = '0.1.103'; await new Promise((r) => setTimeout(r, 0)); });
  expect(document.getElementById('v')!.textContent).toBe('0.1.103');
  await act(async () => { root.unmount(); });
  delete document.documentElement.dataset.accountsUserscript;
});
