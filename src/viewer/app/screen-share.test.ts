/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { encodeTreeText, type FilterGroupNode } from '../../shared/filter-tree';
import { NO_TRAP_DEF, sameDef } from './screens';
import { parseShare, renumberTree, shareFileName, shareJson, sharedFromHash, shareUrl, SHARE_MAX, type SharedScreen } from './screen-share';

const X: SharedScreen = { name: 'Demo', def: { ...NO_TRAP_DEF, show: ['symbol'] } };

test('a shared screen reads back as the same screen and name', () => {
  const back = parseShare(shareJson({ name: 'A', def: NO_TRAP_DEF }));
  expect(back?.name).toBe('A');
  expect(sameDef(back!.def, NO_TRAP_DEF)).toBe(true);
  expect(parseShare(shareJson({ name: 'A', def: NO_TRAP_DEF }, true))?.name).toBe('A');
});

test('the address carries the screen: read back equal, plain or broken addresses give null', () => {
  expect(sharedFromHash('#positions?s=' + encodeTreeText(shareJson(X)))).toEqual(parseShare(shareJson(X)));
  expect(sharedFromHash('#positions')).toBeNull();
  expect(sharedFromHash('#positions?s=***')).toBeNull();
  expect(sharedFromHash('#positions?s=' + encodeTreeText('not json'))).toBeNull();
  const url = shareUrl(X, 'https://example.test/accounts/');
  expect(url.startsWith('https://example.test/accounts/#positions?s=')).toBe(true);
  expect(sharedFromHash(url.slice(url.indexOf('#')))).toEqual(parseShare(shareJson(X)));
});

test('too long, empty and bad texts are not screens', () => {
  expect(parseShare('x'.repeat(SHARE_MAX + 1))).toBeNull();
  expect(parseShare('')).toBeNull();
  expect(parseShare('# README of a repository')).toBeNull();
  expect(parseShare('[]')).toBeNull();
  expect(parseShare('{"version":2,"name":"A"}')).toBeNull();
});

test('the name is cut to 40 letters, an empty one becomes Shared', () => {
  expect(parseShare(shareJson({ name: 'a'.repeat(60), def: NO_TRAP_DEF }))?.name).toBe('a'.repeat(40));
  expect(parseShare(shareJson({ name: '   ', def: NO_TRAP_DEF }))?.name).toBe('Shared');
});

test('every node id of a parsed tree is n0, n1, ... in reading order', () => {
  const t = parseShare(shareJson(X))!.def.tree;
  const ids: string[] = [];
  const walk = (n: FilterGroupNode['children'][number] | FilterGroupNode): void => { ids.push(n.id); if (n.kind === 'group') n.children.forEach(walk); };
  walk(t);
  expect(ids).toEqual(ids.map((_, i) => `n${i}`));
  expect(renumberTree(t)).toEqual(t);
});

test('the file name is screen-<a-z0-9 and dashes>.json', () => {
  expect(shareFileName('No Dividends Trap')).toBe('screen-no-dividends-trap.json');
  expect(shareFileName('!!!')).toBe('screen-shared.json');
});
