/// <reference types="bun" />
/// <reference lib="esnext" />
// useOutsidePress and useCopied (review RE6): one hook for the four outside-press copies and the three copied flags
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('useOutsidePress: a press outside runs onAway, one inside does not, and only while active', async () => {
  const { act, useRef } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useOutsidePress } = await import('./useOutsidePress');
  const aways: string[] = [];
  function Box({ active, kind }: { active: boolean; kind: 'pointer' | 'mouse' }) {
    const box = useRef<HTMLDivElement>(null);
    useOutsidePress([box], (e) => aways.push((e.target as HTMLElement).id), active, kind);
    return <div ref={box} id="in"><b id="child" /></div>;
  }
  document.body.innerHTML = '<div id="root"></div><p id="out"></p>';
  const root = createRoot(document.getElementById('root')!);
  const press = (type: string, id: string) => document.getElementById(id)!.dispatchEvent(new Event(type, { bubbles: true }));
  try {
    await act(async () => { root.render(<Box active={false} kind="pointer" />); });
    press('pointerdown', 'out');
    expect(aways).toEqual([]); // not active: nothing listens
    await act(async () => { root.render(<Box active kind="pointer" />); });
    press('pointerdown', 'child');
    press('pointerdown', 'in');
    expect(aways).toEqual([]); // inside the box
    press('pointerdown', 'out');
    press('mousedown', 'out');
    expect(aways).toEqual(['out']); // pointer kind hears pointerdown only
    await act(async () => { root.render(<Box active kind="mouse" />); });
    press('mousedown', 'out');
    press('pointerdown', 'out');
    expect(aways).toEqual(['out', 'out']); // mouse kind hears mousedown only
    await act(async () => { root.render(<Box active={false} kind="mouse" />); });
    press('mousedown', 'out');
    expect(aways).toHaveLength(2); // inactive again: the listener is gone
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('useCopied: copied for the time after a copy, a second copy starts the time again, a refused copy marks nothing', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useCopied } = await import('./useCopied');
  const written: string[] = [];
  let refuse = false;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => { if (refuse) throw new Error('no'); written.push(s); } } });
  let copy: (text: string) => Promise<void> = async () => {};
  function Probe() { const [c, fn] = useCopied(60); copy = fn; return <i data-copied={c ? 'yes' : 'no'} />; }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const state = () => document.querySelector('[data-copied]')!.getAttribute('data-copied');
  try {
    await act(async () => { root.render(<Probe />); });
    expect(state()).toBe('no');
    refuse = true;
    await act(async () => { await copy('x'); });
    expect(state()).toBe('no');
    refuse = false;
    await act(async () => { await copy('a'); });
    expect(state()).toBe('yes');
    expect(written).toEqual(['a']);
    await act(async () => { await sleep(40); await copy('b'); }); // 40 ms in: starts again
    await act(async () => { await sleep(40); }); // 80 ms after the first copy, 40 after the second
    expect(state()).toBe('yes');
    await act(async () => { await sleep(60); });
    expect(state()).toBe('no');
    expect(written).toEqual(['a', 'b']);
  } finally {
    await act(async () => { root.unmount(); });
  }
});

test('useCopied clears its timer when the component goes away (no state change after unmount)', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { useCopied } = await import('./useCopied');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
  let copy: (text: string) => Promise<void> = async () => {};
  const errors: unknown[] = [];
  const spy = console.error; console.error = (...a: unknown[]) => { errors.push(a); };
  function Probe() { const [, fn] = useCopied(20); copy = fn; return null; }
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  try {
    await act(async () => { root.render(<Probe />); });
    await act(async () => { await copy('a'); });
    await act(async () => { root.unmount(); });
    await sleep(50);
    expect(errors).toEqual([]);
  } finally { console.error = spy; }
});
