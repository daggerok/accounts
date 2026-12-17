/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The builder of the screens (plan composable-screener, step 2): ALL | ANY, ! , + Sub-group and its depth limit, Duplicate, remove, Wrap
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { FilterGroupNode } from '../../shared/filter-tree';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'https://daggerok.github.io/accounts/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const mount = async () => {
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TreeBuilder } = await import('./TreeBuilder');
  const { columnRule } = await import('../app/screen-predicates');
  // a fixed tree of plain column rules with a negated group (the shape No Dividends Trap had before the named rules), independent of the ready screens
  const START: FilterGroupNode = { id: 'n0', kind: 'group', combinator: 'AND', children: [
    columnRule('n1', 'dividendAmount', '>0'),
    { id: 'n2', kind: 'group', combinator: 'AND', negated: true, children: [columnRule('n3', 'distRate', '>8'), columnRule('n4', 'totalGlPct', '<-10')] },
  ] };
  let tree = START;
  const Holder = () => {
    const [t, setT] = useState(START);
    tree = t;
    return <TreeBuilder tree={t} onChange={setT} />;
  };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => { root.render(<Holder />); });
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  return { act, root, click, tree: () => tree };
};
const q = <T extends Element = HTMLButtonElement>(sel: string) => document.querySelector<T>(sel)!;

test('ALL | ANY: a press on the root ANY segment makes the root OR', async () => {
  const { act, root, click, tree } = await mount();
  expect(tree().combinator).toBe('AND');
  const any = Array.from(q('[data-group="n0"] [role=radiogroup]').querySelectorAll('button')).find((b) => b.textContent === 'ANY (OR)')!;
  await click(any);
  expect(tree().combinator).toBe('OR');
  await act(async () => root.unmount());
});

test('+ Sub-group three levels deep: the fourth is aria-disabled and a click changes nothing', async () => {
  const { act, root, click, tree } = await mount();
  expect(q('[data-group="n0"] > div [data-add-group]').getAttribute('aria-disabled')).toBeNull();
  await click(q('[data-group="n0"] > div [data-add-group]')); // level 2 (n5)
  await click(q('[data-group="n5"] > div [data-add-group]')); // level 3 (n6)
  const deep = q('[data-group="n6"] > div [data-add-group]');
  expect(q('[data-group="n6"]').getAttribute('data-depth')).toBe('3');
  expect(deep.getAttribute('aria-disabled')).toBe('true');
  const before = JSON.stringify(tree());
  await click(deep);
  expect(JSON.stringify(tree())).toBe(before);
  await act(async () => root.unmount());
});

test('! on a rule turns it around, again it is gone', async () => {
  const { act, root, click, tree } = await mount();
  const rule = () => tree().children.find((c) => c.id === 'n1')!;
  expect(rule().negated).toBeUndefined();
  await click(q('[data-rule="n1"] [data-negate]'));
  expect(rule().negated).toBe(true);
  expect(q('[data-rule="n1"] [data-negate]').getAttribute('aria-pressed')).toBe('true');
  await click(q('[data-rule="n1"] [data-negate]'));
  expect('negated' in rule()).toBe(false);
  await act(async () => root.unmount());
});

test('Duplicate of group n2 puts a negated copy with new ids right after it; remove drops a rule; Wrap puts a rule into a group', async () => {
  const { act, root, click, tree } = await mount();
  await click(q('[data-group="n2"] > div [data-duplicate]'));
  const kids = tree().children;
  expect(kids.length).toBe(3);
  const copy = kids[2]!;
  expect(copy.kind).toBe('group');
  expect(copy.negated).toBe(true);
  expect(['n1', 'n2', 'n3', 'n4'].includes(copy.id)).toBe(false);
  const own = copy.kind === 'group' ? copy.children.map((c) => c.id) : [];
  expect(own.some((id) => ['n3', 'n4'].includes(id))).toBe(false);
  await click(q('[data-rule="n3"] button[aria-label^="Remove this rule"]'));
  expect(document.querySelector('[data-rule="n3"]')).toBeNull();
  await click(q('[data-rule="n1"] [data-wrap]'));
  const wrapped = tree().children[0]!;
  expect(wrapped.kind).toBe('group');
  expect(wrapped.kind === 'group' ? wrapped.children.map((c) => c.id) : []).toEqual(['n1']);
  await act(async () => root.unmount());
});

test('the remove X is the first button of a rule row and of a sub-group head, and the root has none (owner 2026-12-16)', async () => {
  const { act, root } = await mount();
  const firstLabel = (sel: string) => q(sel).querySelector('button')!.getAttribute('aria-label')!;
  expect(firstLabel('[data-rule="n1"]')).toStartWith('Remove this rule');
  expect(firstLabel('[data-group="n2"] > div')).toStartWith('Remove this group');
  expect(document.querySelectorAll('[data-group="n0"] > div:first-child > button[aria-label^="Remove this group"]').length).toBe(0);
  expect(q('[data-group="n0"] > div').querySelector('button')!.getAttribute('aria-label') ?? '').not.toStartWith('Remove');
  await act(async () => root.unmount());
});
