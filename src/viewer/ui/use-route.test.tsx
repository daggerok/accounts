/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The page in the address with the app's own hook: the address wins on load, a page chosen later adds a history step,
// Back opens the page before
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/#adp-summary' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a hash wins on load, a tab click writes it, Back and a typed address open their page', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { useStore } = await import('./useStore');
  const { useRoute } = await import('./useRoute');
  setPrefs({ tab: 'positions' });
  const drawn: string[] = [];
  function Page() {
    const pr = useStore(prefs);
    useRoute(pr.tab);
    drawn.push(pr.tab);
    return <span>{pr.tab}</span>;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const steps = history.length;
  await act(async () => root.render(<Page />));
  // the saved Positions gave way to the page in the address, and the address stayed as it was, with no new step
  expect(prefs.get().tab).toBe('adpSummary');
  expect(location.hash).toBe('#adp-summary');
  expect(history.length).toBe(steps);
  expect(location.pathname).toBe('/accounts/');
  // a page chosen: its address, one step more
  await act(async () => setPrefs({ tab: 'reports' }));
  expect(location.hash).toBe('#fidelity-reports');
  expect(history.length).toBe(steps + 1);
  // Back: the page before
  await act(async () => { history.back(); await new Promise((r) => setTimeout(r, 20)); });
  expect(location.hash).toBe('#adp-summary');
  expect(prefs.get().tab).toBe('adpSummary');
  // an address typed by hand opens its page; an unknown one keeps the page and is written over
  await act(async () => { location.hash = '#fidelity-taxes'; window.dispatchEvent(new Event('hashchange')); });
  expect(prefs.get().tab).toBe('taxes');
  await act(async () => { history.replaceState(null, '', '#X10000001'); window.dispatchEvent(new Event('hashchange')); });
  expect(prefs.get().tab).toBe('taxes');
  expect(location.hash).toBe('#fidelity-taxes');
  await act(async () => setPrefs({ tab: 'summary' }));
  expect(location.hash).toBe('#fidelity-summary');
  await act(async () => root.unmount());
});
