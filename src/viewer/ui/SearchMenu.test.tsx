/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The searchable + menu: its pure rules and the open, type, pick path. Made-up items only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { enabledValues, filterMenu, moveHighlight, type MenuGroup } from './SearchMenu';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1246/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const groups: MenuGroup[] = [
  { label: 'Dividend rules', items: [{ value: 'a', label: 'Demo yield' }, { value: 'b', label: 'Demo growth', disabled: true, title: 'needs data' }] },
  { label: 'Fundamentals', items: [{ value: 'c', label: 'Demo ROE' }, { value: 'd', label: 'Demo debt' }] },
];

test('filterMenu: substring of the label, any case, empty groups hidden, order kept', () => {
  expect(filterMenu(groups, 'DEMO R').map((g) => g.items.map((i) => i.value))).toEqual([['c']]);
  expect(filterMenu(groups, 'demo').map((g) => g.label)).toEqual(['Dividend rules', 'Fundamentals']);
  expect(filterMenu(groups, '').length).toBe(2);
  expect(filterMenu(groups, 'zzz')).toEqual([]);
});

test('filterMenu: a group name lists the whole group', () => {
  expect(filterMenu(groups, 'fundamentals').map((g) => [g.label, g.items.length])).toEqual([['Fundamentals', 2]]);
});

test('enabledValues skips disabled; moveHighlight wraps', () => {
  expect(enabledValues(groups)).toEqual(['a', 'c', 'd']);
  expect(moveHighlight(['a', 'c', 'd'], 'd', 1)).toBe('a');
  expect(moveHighlight(['a', 'c', 'd'], 'a', -1)).toBe('d');
  expect(moveHighlight(['a', 'c', 'd'], undefined, 1)).toBe('a');
  expect(moveHighlight([], 'a', 1)).toBeUndefined();
});

test('menu: open, type, Enter picks the first match; Escape and outside click close; disabled cannot be picked; no match line', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { SearchMenu } = await import('./SearchMenu');
  document.body.innerHTML = '<div id="root"></div><p id="out"></p>';
  const picked: string[] = [];
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<SearchMenu label="Add" groups={groups} onPick={(v) => picked.push(v)} />));
  const btn = () => document.querySelector<HTMLButtonElement>('button')!;
  const menu = () => document.querySelector('[data-search-menu]');
  const type = async (text: string) => {
    const input = document.querySelector<HTMLInputElement>('[data-search-menu] input')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  const key = async (k: string) => { await act(async () => { document.querySelector('[data-search-menu] input')!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

  await act(async () => btn().click());
  expect(document.activeElement?.tagName).toBe('INPUT');
  await type('demo');
  await key('ArrowDown');
  await key('Enter');
  expect(picked).toEqual(['c']);
  expect(menu()).toBeNull();

  await act(async () => btn().click());
  await type('growth');
  expect(menu()!.querySelector('[data-value="b"]')!.getAttribute('title')).toBe('needs data');
  await act(async () => { menu()!.querySelector<HTMLElement>('[data-value="b"]')!.click(); });
  await key('Enter');
  expect(picked).toEqual(['c']);
  expect(menu()).not.toBeNull();
  await type('zzz');
  expect(menu()!.textContent).toContain('No match');
  await key('Escape');
  expect(menu()).toBeNull();

  await act(async () => btn().click());
  await act(async () => { document.getElementById('out')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
  expect(menu()).toBeNull();
  await act(async () => root.unmount());
});
