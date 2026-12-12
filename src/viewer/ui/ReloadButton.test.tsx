/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The ↻ button: Reading... and off while a read runs, the note after it (up to date, updated, not reached) for a few
// seconds; GetStarted's button without the optional parts stays as it was
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1245/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

test('readNote: nothing before a read, three sentences after one', async () => {
  const { readNote } = await import('./ReloadButton');
  expect(readNote(null, 'en')).toBeNull();
  expect(readNote({ kind: 'same', generatedAt: '2026-12-12T15:30:00Z' }, 'en')).toMatch(/^Up to date, data from Dec 12/);
  expect(readNote({ kind: 'newer', generatedAt: '2026-12-12T15:30:00Z' }, 'en')).toMatch(/^Updated, new data from Dec 12/);
  expect(readNote({ kind: 'failed', generatedAt: null }, 'en')).toBe('Could not reach the repository, showing the saved copy');
});

test('the button: plain by default, Reading... and disabled while reading, a note next to it that goes after the time', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ReloadButton, useReadNote } = await import('./ReloadButton');
  const { createStore } = await import('../../shared/store');
  const result = createStore<import('../app/compounders-feed').ReadResult | null>(null);
  const reading = createStore(false);
  const { useStore } = await import('./useStore');
  const Demo = () => <ReloadButton name="demo" label="Demo data" onClick={() => undefined} reading={useStore(reading)} note={useReadNote(result, 30)} />;
  document.body.innerHTML = '<div id="root"></div><div id="plain"></div>';
  const root = createRoot(document.getElementById('root')!);
  const plain = createRoot(document.getElementById('plain')!);
  await act(async () => plain.render(<ReloadButton label="Load from the sheet" onClick={() => undefined} />));
  expect(document.querySelector('#plain button')!.textContent).toBe('↻ Load from the sheet');
  expect(document.querySelector('#plain [data-reload-note]')).toBeNull();
  await act(async () => root.render(<Demo />));
  const btn = () => document.querySelector<HTMLButtonElement>('[data-reload="demo"]')!;
  expect(btn().textContent).toBe('↻ Demo data');
  expect(btn().disabled).toBe(false);
  await act(async () => reading.set(true));
  expect(btn().textContent).toBe('↻ Reading...');
  expect(btn().disabled).toBe(true);
  await act(async () => { reading.set(false); result.set({ kind: 'same', generatedAt: '2026-12-12T15:30:00Z' }); });
  expect(document.querySelector('[data-reload-note="demo"]')!.textContent).toMatch(/^Up to date, data from Dec 12/);
  await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
  expect(document.querySelector('[data-reload-note]')).toBeNull();
  // the next read (a click) clears the result first, the next answer shows again
  await act(async () => { result.set(null); result.set({ kind: 'failed', generatedAt: null }); });
  expect(document.querySelector('[data-reload-note="demo"]')!.textContent).toBe('Could not reach the repository, showing the saved copy');
  await act(async () => { root.unmount(); plain.unmount(); });
});
