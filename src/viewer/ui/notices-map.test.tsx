/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The notifications map at #notices (owner 2026-12-05): its address survives the load, a page chosen or ✕ leaves it, and the
// page draws every kind with the last notice of the seen ones; Clear map asks inside the app and clears only the logs
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/#notices' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('#notices stays on load, a tab leaves it, ✕ goes back to the saved page', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { prefs, setPrefs } = await import('../app/prefs');
  const { closeNotices, openNotices } = await import('../app/notices-page');
  const { routeView } = await import('../app/route');
  const { useStore } = await import('./useStore');
  const { goPage, useRoute } = await import('./useRoute');
  setPrefs({ tab: 'positions' });
  // the map is one view of the address (app/route.ts): another test file may have left another view behind
  routeView.set({ kind: 'page' });
  function Page() {
    const pr = useStore(prefs);
    const view = useRoute(pr.tab, 'fidelity');
    return <span>{view.kind}</span>;
  }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Page />));
  expect(location.hash).toBe('#notices');
  expect(routeView.get().kind).toBe('notices');
  expect(prefs.get().tab).toBe('positions');
  // another page chosen (a tab, the logo): its address, the map gone
  await act(async () => goPage('activity'));
  expect(location.hash).toBe('#activity/fidelity');
  expect(routeView.get().kind).toBe('page');
  // opened again from ⚙️ Settings or the site map: one step of the history; ✕: the saved page
  const steps = history.length;
  await act(async () => openNotices());
  expect(location.hash).toBe('#notices');
  expect(history.length).toBe(steps + 1);
  expect(routeView.get().kind).toBe('notices');
  await act(async () => closeNotices());
  expect(location.hash).toBe('#activity/fidelity');
  expect(routeView.get().kind).toBe('page');
  expect(prefs.get().tab).toBe('activity');
  // an address typed or walked to opens the map again
  await act(async () => { location.hash = '#notices'; window.dispatchEvent(new Event('hashchange')); });
  expect(routeView.get().kind).toBe('notices');
  await act(async () => root.unmount());
  routeView.set({ kind: 'page' });
});

test('the map draws every kind, the seen ones first with their lines; the filter and Clear map', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { noticeOf, NOTICE_LOG_KEY } = await import('../../shared/notice');
  const { noticeKind } = await import('../../shared/notice-log');
  const { jobFailed, positionsRead } = await import('../../shared/notice-words');
  const { NOTICE_CATALOG } = await import('../app/notice-catalog');
  const { noteOwn, ownNoticeLog, scriptNoticeLog } = await import('../app/notice-logs');
  const { setPrefs } = await import('../app/prefs');
  const { NoticesMap } = await import('./NoticesMap');
  setPrefs({ noticesFilter: 'all' });
  ownNoticeLog.set({}); // the log is shared by the test files of the run: a notice noted elsewhere would be one row too many
  const failed = noticeOf('error', jobFailed('betas', new Error('made-up failure')), Date.UTC(2026, 0, 2, 15), 'fidelity');
  const read = noticeOf('ok', positionsRead(3, 40, true), Date.UTC(2026, 0, 2, 14), 'fidelity');
  scriptNoticeLog.set({ [noticeKind(failed)]: failed, [noticeKind(read)]: read });
  noteOwn(noticeOf('warning', [{ key: 'The browser blocked the Fidelity window: press 👀 to start watching' }], Date.UTC(2026, 0, 2, 13)));
  expect(localStorage.getItem(NOTICE_LOG_KEY)).toContain('app:warning:');
  const posted: unknown[] = [];
  window.addEventListener('message', (e) => posted.push(e.data));
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<NoticesMap />));
  const rows = () => Array.from(document.querySelectorAll('[data-notice-kind]'));
  expect(rows().length).toBe(NOTICE_CATALOG.length);
  expect(document.querySelector('[data-notices-counts]')!.textContent).toContain(`Seen: 3 of ${NOTICE_CATALOG.length}`);
  // the Fidelity card: the failure on top with its reason, then the saved positions with the numbers under the title
  const fidelity = Array.from(document.querySelectorAll('[data-card="notices-fidelity"] [data-notice-kind]'));
  expect(fidelity[0]!.getAttribute('data-notice-kind')).toBe(noticeKind(failed));
  expect(fidelity[0]!.textContent).toContain('made-up failure');
  expect(fidelity[1]!.textContent).toContain('Google Sheets updated · Accounts: …');
  expect(fidelity[1]!.textContent).toContain('Positions: 40');
  expect(fidelity[2]!.getAttribute('data-seen')).toBe('no');
  expect(fidelity[2]!.querySelector('[data-notice-when]')!.textContent).toBe('not seen yet');
  expect(document.querySelector('[data-card="notices-app"] [data-seen="yes"]')).not.toBeNull();
  // Seen: only the three
  const pill = (name: string) => Array.from(document.querySelectorAll('[role=radio]')).find((b) => b.textContent === name) as HTMLButtonElement;
  await act(async () => pill('Seen').click());
  expect(rows().length).toBe(3);
  expect(document.querySelector('[data-card="notices-adp"]')).toBeNull();
  // Clear map asks first; Cancel keeps everything, Clear forgets both logs and tells the script
  await act(async () => (document.querySelector('[data-clear-map]') as HTMLButtonElement).click());
  await act(async () => (document.querySelector('[data-clear-no]') as HTMLButtonElement).click());
  expect(rows().length).toBe(3);
  await act(async () => (document.querySelector('[data-clear-map]') as HTMLButtonElement).click());
  await act(async () => { (document.querySelector('[data-clear-yes]') as HTMLButtonElement).click(); await new Promise((r) => setTimeout(r, 10)); });
  expect(rows().length).toBe(0);
  expect(Object.keys(scriptNoticeLog.get()).length + Object.keys(ownNoticeLog.get()).length).toBe(0);
  expect(localStorage.getItem(NOTICE_LOG_KEY)).toBeNull();
  expect(posted).toContainEqual({ type: 'accounts:notice-log-clear' });
  expect((document.querySelector('[data-clear-map]') as HTMLButtonElement).disabled).toBe(true);
  await act(async () => setPrefs({ noticesFilter: 'all' }));
  await act(async () => root.unmount());
});
