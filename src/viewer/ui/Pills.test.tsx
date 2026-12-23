/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// A pill of a choice of one can be off with a hint (disabledOf): dimmed, the hint as its tooltip, a click changes nothing;
// the other pills and a row without disabledOf work as before
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const ITEMS = ['D', 'W', 'M', 'Q', 'Y'] as const;
type Item = (typeof ITEMS)[number];

async function draw(disabledOf?: (v: Item) => string | null) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Pills } = await import('./Pills');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const seen: Item[] = [];
  await act(async () => root.render(<Pills items={ITEMS} value="Q" label="Interval" labelOf={(v) => v} onChange={(v) => seen.push(v)} disabledOf={disabledOf} />));
  const pill = (v: Item) => Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]')).find((b) => b.textContent === v)!;
  const click = (v: Item) => act(async () => pill(v).click());
  return { seen, pill, click, unmount: () => act(async () => root.unmount()) };
}

test('an off pill is dimmed, says why in its tooltip and ignores a click; the others still choose', async () => {
  const { seen, pill, click, unmount } = await draw((v) => (v === 'D' ? 'A day has one value: see Line' : v === 'W' ? 'The 401k has fewer than two values per week' : null));
  expect(pill('D').getAttribute('aria-disabled')).toBe('true');
  expect(pill('D').title).toBe('A day has one value: see Line');
  expect(pill('D').className.split(' ')).toEqual(expect.arrayContaining(['cursor-not-allowed', 'opacity-50']));
  expect(pill('W').title).toBe('The 401k has fewer than two values per week');
  await click('D');
  await click('W');
  expect(seen).toEqual([]);
  expect(pill('M').hasAttribute('aria-disabled')).toBe(false);
  expect(pill('M').hasAttribute('title')).toBe(false);
  expect(pill('M').className).not.toContain('opacity-50');
  await click('M');
  await click('Y');
  expect(seen).toEqual(['M', 'Y']);
  await unmount();
});

test('the whole row off with one hint (the Line view), the chosen pill still shown as chosen', async () => {
  const { seen, pill, click, unmount } = await draw(() => 'Intervals are for candles');
  for (const v of ITEMS) {
    expect(pill(v).getAttribute('aria-disabled')).toBe('true');
    await click(v);
  }
  expect(pill('Q').getAttribute('aria-checked')).toBe('true');
  expect(seen).toEqual([]);
  await unmount();
});

test('without disabledOf nothing is off', async () => {
  const { seen, click, unmount } = await draw();
  expect(document.querySelectorAll('[aria-disabled], [role=radio][title]')).toHaveLength(0);
  await click('D');
  expect(seen).toEqual(['D']);
  await unmount();
});

test('one Tab stop on the chosen pill; arrows move the focus and choose, over a pill that is off', async () => {
  const { act } = await import('react');
  const { seen, pill, unmount } = await draw((v) => (v === 'Y' ? 'no Y' : null));
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]')).filter((b) => b.tabIndex === 0);
  expect(tabs.map((b) => b.textContent)).toEqual(['Q']);
  const key = (el: HTMLElement, k: string) => act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); });
  pill('Q').focus();
  await key(pill('Q'), 'ArrowRight'); // Y is off: wraps to D
  expect(seen).toEqual(['D']);
  expect(document.activeElement).toBe(pill('D'));
  await key(pill('D'), 'ArrowLeft'); // from the chosen Q (the value did not change in this fixture) to M
  expect(seen).toEqual(['D', 'M']);
  await key(pill('Q'), 'End'); // the last one that is on is Q, already chosen: nothing is sent again
  expect(seen).toEqual(['D', 'M']);
  expect(document.activeElement).toBe(pill('Q'));
  await unmount();
});

test('a dense edge-scrolled row keeps the tight padding, `wide` gives it the padding of a normal track', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Pills } = await import('./Pills');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const classes = () => Array.from(document.querySelectorAll<HTMLElement>('[role=radio]')).map((b) => b.className.split(' '));
  await act(async () => root.render(<Pills items={ITEMS} value="Q" label="Interval" labelOf={(v) => v} onChange={() => undefined} dense edges wide />));
  expect(classes().length).toBe(ITEMS.length);
  for (const c of classes()) { expect(c).toContain('px-2.5'); expect(c).not.toContain('px-1.5'); }
  await act(async () => root.render(<Pills items={ITEMS} value="Q" label="Interval" labelOf={(v) => v} onChange={() => undefined} dense edges />));
  for (const c of classes()) { expect(c).toContain('px-1.5'); expect(c).not.toContain('px-2.5'); }
  await act(async () => root.unmount());
});

test('`fill`: the track takes the whole width and the pills share it equally; without it neither', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Pills } = await import('./Pills');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const draw = (fill: boolean) => act(async () => root.render(<Pills items={ITEMS} value="Q" label="Interval" labelOf={(v) => v} onChange={() => undefined} fill={fill} />));
  const track = () => document.querySelector('[role=radiogroup]')!.classList;
  const radios = () => Array.from(document.querySelectorAll<HTMLElement>('[role=radio]'));
  await draw(true);
  expect(track().contains('w-full')).toBe(true);
  expect(track().contains('w-fit')).toBe(false);
  expect(radios().every((b) => b.classList.contains('flex-1'))).toBe(true);
  await draw(false);
  expect(track().contains('w-fit')).toBe(true);
  expect(radios().some((b) => b.classList.contains('flex-1'))).toBe(false);
  await act(async () => root.unmount());
});
