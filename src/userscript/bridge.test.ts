/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromThisPage } from './bridge';

test('a login is taken only from the viewer page itself, not from a frame or a framing page', () => {
  const top: { parent?: unknown } = {};
  top.parent = top;
  const child = { parent: top };
  expect(fromThisPage({ source: top }, { frameElement: null })).toBe(true); // the page itself (any wrapper of it)
  expect(fromThisPage({ source: child }, { frameElement: null })).toBe(false); // a frame inside the viewer
  expect(fromThisPage({ source: top }, { frameElement: {} })).toBe(false); // the viewer framed by another page
  expect(fromThisPage({ source: null }, { frameElement: null })).toBe(false);
  // the identity check that never held in Tampermonkey's sandbox is gone
  expect(readFileSync(join(__dirname, 'main.ts'), 'utf8')).not.toMatch(/e\.source === window/);
});
