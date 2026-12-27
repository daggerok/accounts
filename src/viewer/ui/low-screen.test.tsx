/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A phone held sideways (owner 2026-12-27): the navbar and the tabs start folded on every page, a tap on the lit piece opens
// them, a scroll down of the page or a table folds them again; turned upright it is a phone as before
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { LOW_QUERY } from '../app/squash';
import { PHONE_QUERY } from './useMedia';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(async () => { await GlobalRegistrator.unregister(); });

type Side = 'upright' | 'sideways' | 'desktop';

const mount = async (first: Side) => {
  let side = first;
  const asked = new Map<string, Set<(e: { matches: boolean }) => void>>();
  const holds = (q: string) => (q === LOW_QUERY ? side === 'sideways' : q === PHONE_QUERY ? side === 'upright' : false);
  globalThis.matchMedia = ((q: string) => ({
    get matches() { return holds(q); },
    addEventListener: (_: string, f: (e: { matches: boolean }) => void) => { asked.set(q, (asked.get(q) ?? new Set()).add(f)); },
    removeEventListener: (_: string, f: (e: { matches: boolean }) => void) => { asked.get(q)?.delete(f); },
  })) as unknown as typeof matchMedia;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { usePhoneFold } = await import('./usePhoneFold');
  const { useMedia } = await import('./useMedia');
  let now!: ReturnType<typeof usePhoneFold>;
  const Probe = ({ open, screens }: { open: string | null; screens: boolean }) => {
    now = usePhoneFold(useMedia(PHONE_QUERY), open, 'page', false, screens, true);
    return <div data-scroll=""><input /><main><div id="rows" /></main><div id="panel" /></div>;
  };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = async (open: string | null, screens = false) => { await act(async () => { root.render(<Probe open={open} screens={screens} />); }); };
  await draw('positions');
  return {
    draw,
    nav: () => now.navFlat,
    state: () => [now.flat, now.lined],
    does: async (f: (n: typeof now) => void) => { await act(async () => { f(now); }); },
    turn: async (to: Side) => { await act(async () => { side = to; asked.forEach((all, q) => all.forEach((f) => f({ matches: holds(q) }))); }); },
    scroll: async (sel: string, ...tops: number[]) => { for (const top of tops) await act(async () => { const el = document.querySelector<HTMLElement>(sel)!; el.scrollTop = top; el.dispatchEvent(new Event('scroll')); }); },
    close: async () => { await act(async () => { root.unmount(); }); },
  };
};

test('sideways starts folded, the top of the rows does not open it, a tap does, a scroll down folds them', async () => {
  const p = await mount('sideways');
  expect(p.state()).toEqual([true, true]);
  await p.does((n) => n.onAsk('squash'));
  expect(p.state()).toEqual([true, true]);
  await p.does((n) => n.onAsk('open'));
  expect(p.state()).toEqual([true, true]);
  await p.does((n) => n.setHeld(true));
  expect(p.state()).toEqual([false, true]);
  await p.scroll('#panel', 0, 500); // a panel over the page
  expect(p.state()).toEqual([false, true]);
  await p.scroll('#rows', 300, 250, 300);
  expect(p.state()).toEqual([false, true]);
  await p.scroll('#rows', 311);
  expect(p.state()).toEqual([true, true]);
  // another page starts folded too; a map with no tab lit keeps the navbar
  await p.does((n) => n.setHeld(true));
  await p.draw('closed');
  expect(p.state()).toEqual([true, true]);
  await p.draw(null);
  expect(p.state()).toEqual([false, false]);
  await p.close();
});

test('the screens panel of a phone held sideways folds the navbar alone and stays while the page scrolls', async () => {
  const p = await mount('sideways');
  await p.does((n) => n.setHeld(true));
  expect(p.nav()).toBe(false);
  await p.draw('positions', true);
  expect([p.nav(), ...p.state()]).toEqual([true, false, true]);
  await p.scroll('#rows', 0, 500);
  expect([p.nav(), ...p.state()]).toEqual([true, false, true]);
  await p.draw('positions');
  expect(p.nav()).toBe(false);
  await p.close();
  const up = await mount('upright');
  await up.draw('positions', true);
  expect(up.nav()).toBe(false);
  await up.close();
});

test('turned and turned back: each side has its own state, nothing stays folded or open', async () => {
  const p = await mount('upright');
  expect(p.state()).toEqual([false, false]);
  await p.turn('sideways');
  expect(p.state()).toEqual([true, true]);
  await p.does((n) => n.setHeld(true));
  await p.turn('upright');
  expect(p.state()).toEqual([false, false]);
  await p.does((n) => n.onAsk('squash'));
  expect(p.state()).toEqual([true, true]);
  await p.turn('sideways');
  expect(p.state()).toEqual([true, true]);
  await p.close();
});

test('a keyboard that lowers the page folds nothing; a mouse window never folds', async () => {
  const p = await mount('desktop');
  document.querySelector<HTMLInputElement>('input')!.focus();
  await p.turn('sideways'); // the same width: only the height went
  expect(p.state()).toEqual([false, false]);
  await p.turn('desktop');
  document.querySelector<HTMLInputElement>('input')!.blur();
  expect(p.state()).toEqual([false, false]);
  await p.close();
});
