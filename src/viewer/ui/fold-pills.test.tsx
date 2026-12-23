/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The fold chips of the Upcoming card on a phone (ui/FoldPills.tsx, ui/UpcomingControls.tsx, ui/HeadGroup.tsx)
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const media = (phone: boolean) => { (window as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: phone && q === '(max-width: 639.98px)', addEventListener() {}, removeEventListener() {} }); (globalThis as unknown as { matchMedia: unknown }).matchMedia = window.matchMedia; };
const q = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
async function render(node: React.ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(node));
  return { act, unmount: () => act(async () => root.unmount()), click: (el: Element) => act(async () => (el as HTMLElement).click()) };
}

test('not a phone: the pills stand in place; a phone: a chip that opens them sideways and closes', async () => {
  const { FoldPills } = await import('./FoldPills');
  media(false);
  const seen: string[] = [];
  const node = (closeOnPick: boolean) => <FoldPills name="w" label="Until" summary="MTD" side="right" closeOnPick={closeOnPick}><button data-opt onClick={() => seen.push('1M')}>1M</button></FoldPills>;
  let r = await render(node(true));
  expect(q('[data-fold-chip]')).toBeNull();
  expect(q('[data-opt]')).not.toBeNull();
  await r.unmount();
  media(true);
  r = await render(node(true));
  const chip = q('[data-fold-chip]')!;
  expect(chip.getAttribute('aria-label')).toBe('Until: MTD');
  expect(q('[data-fold-strip]')!.getAttribute('data-open')).toBe('no');
  await r.click(chip);
  expect(q('[data-fold-strip]')!.getAttribute('data-open')).toBe('yes');
  await r.click(q('[data-opt]')!);
  expect(seen).toEqual(['1M']);
  expect(q('[data-fold-strip]')!.getAttribute('data-open')).toBe('no');
  await r.unmount();
  r = await render(node(false));
  await r.click(q('[data-fold-chip]')!);
  await r.click(q('[data-opt]')!);
  expect(q('[data-fold-strip]')!.getAttribute('data-open')).toBe('yes');
  await r.click(q('[data-fold-close]')!);
  expect(q('[data-fold-strip]')!.getAttribute('data-open')).toBe('no');
  await r.unmount();
});

test('the Upcoming controls: one line of chips on a desktop, fold chips and a full width mode track on a phone', async () => {
  const { upcomingControls } = await import('./UpcomingControls');
  const choice = { when: 'upcoming', window: 'MTD', pastWindow: '1Q', of: 'all', sorts: ['payDate', 'yield'], size: 'yield' } as const;
  const draw = (phone: boolean, when: 'upcoming' | 'earnings' = 'upcoming') => { media(phone); const s = upcomingControls({ ...choice, sorts: [...choice.sorts], when }, phone); return render(<div>{s.lead}{s.tools}{s.line('x')}</div>); };
  let r = await draw(false);
  expect(q('[data-fold-chip]')).toBeNull();
  expect(q('[data-div-order] [data-order-pills]')).not.toBeNull();
  await r.unmount();
  r = await draw(true);
  expect(document.querySelectorAll('[data-fold-chip]').length).toBe(2);
  expect(q('[data-head-group="div-window"][data-phone="title"] [data-fold-pills="div-window"]')!.textContent).toContain('MTD');
  expect(q('[data-fold-pills="div-sort"] [data-fold-chip]')!.textContent).toContain('Payout date +1');
  expect(q('[data-div-controls] [role=radiogroup]')!.classList.contains('w-full')).toBe(true);
  await r.unmount();
  r = await draw(true, 'earnings');
  expect(q('[data-fold-pills="div-sort"]')).toBeNull();
  await r.unmount();
  media(false);
});

test('HeadGroup on a phone: a line of its own, shared with the tools, or on the title line', async () => {
  const { HeadGroup } = await import('./HeadGroup');
  const r = await render(<><HeadGroup place="middle" name="a">a</HeadGroup><HeadGroup place="right" name="b" phone="share">b</HeadGroup><HeadGroup place="middle" name="c" phone="title">c</HeadGroup></>);
  const cls = (n: string) => q(`[data-head-group="${n}"]`)!.className;
  expect(cls('a')).toContain('max-sm:basis-full');
  expect(cls('b')).toContain('max-sm:order-3');
  expect(cls('b')).not.toContain('max-sm:basis-full');
  expect(cls('c')).not.toContain('max-sm:order');
  await r.unmount();
});
