/// <reference types="bun" />
/// <reference lib="esnext" />
// A component draws again only when a saved choice it reads changes (review RE2): usePref and usePrefs read single
// fields of the prefs store, useStoreField and useStorePick of any store
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('a component on usePref(noticesAt) does not draw again when another choice changes', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { usePref, usePrefs, useStore } = await import('./useStore');
  const { prefs, setPrefs } = await import('../app/prefs');
  const draws = { one: 0, pick: 0, whole: 0 };
  function One() { draws.one += 1; return <i data-one>{usePref('noticesAt')}</i>; }
  function Pick() { draws.pick += 1; const pr = usePrefs('noticesAt', 'tab'); return <i data-pick>{`${pr.noticesAt} ${pr.tab}`}</i>; }
  function Whole() { draws.whole += 1; useStore(prefs); return null; }
  const before = prefs.get();
  // values other than the ones the store holds now (other test files share the module)
  const corner = before.noticesAt === 'bottom-left' ? 'top-left' : 'bottom-left';
  const tab = before.tab === 'activity' ? 'reports' : 'activity';
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  try {
    await act(async () => { root.render(<><One /><Pick /><Whole /></>); });
    expect(draws).toEqual({ one: 1, pick: 1, whole: 1 });
    await act(async () => { setPrefs({ search: `${before.search}x` }); });
    expect(draws).toEqual({ one: 1, pick: 1, whole: 2 }); // only the whole-store reader
    await act(async () => { setPrefs({ noticesAt: corner }); });
    expect(draws).toEqual({ one: 2, pick: 2, whole: 3 });
    expect(document.querySelector('[data-one]')!.textContent).toBe(corner);
    await act(async () => { setPrefs({ tab }); });
    expect(draws).toEqual({ one: 2, pick: 3, whole: 4 });
    expect(document.querySelector('[data-pick]')!.textContent).toBe(`${corner} ${tab}`);
  } finally {
    await act(async () => { root.unmount(); });
    prefs.set(before);
  }
});

test('useStoreField and useStorePick follow only their fields of any store', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useStoreField, useStorePick } = await import('./useStore');
  const { createStore } = await import('../../shared/store');
  const s = createStore({ busy: false, error: '', log: [] as string[] });
  let draws = 0;
  function Status() { draws += 1; const busy = useStoreField(s, 'busy'); const g = useStorePick(s, ['busy', 'error']); return <i data-status>{`${busy} ${g.error}`}</i>; }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  try {
    await act(async () => { root.render(<Status />); });
    await act(async () => { s.set({ ...s.get(), log: ['a line'] }); });
    expect(draws).toBe(1); // a log line: nothing to draw
    await act(async () => { s.set({ ...s.get(), error: 'lost' }); });
    expect(draws).toBe(2);
    expect(document.querySelector('[data-status]')!.textContent).toBe('false lost');
  } finally {
    await act(async () => { root.unmount(); });
  }
});
