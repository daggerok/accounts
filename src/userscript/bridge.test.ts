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

test('the viewer bridge drops a message nobody posted: isTrusted is the first check of its handler', () => {
  const src = readFileSync(join(__dirname, 'viewer-bridge.ts'), 'utf8');
  const at = src.indexOf("if (!e.isTrusted) return;");
  expect(at).toBeGreaterThan(0);
  // the line right before the origin check of the bridge handler, no code between them (the shape check follows: shared/bridge.ts)
  expect(src.slice(at).split('\n').slice(0, 2).map((l) => l.trim())).toEqual(['if (!e.isTrusted) return;', "if (e.origin !== location.origin) return;"]);
  expect(src.slice(src.lastIndexOf('window.addEventListener', at), at)).toMatch(/^window\.addEventListener\('message', \(e\) => \{\s*(\/\/[^\n]*\s*)?$/);
  // a dispatched event is not trusted, a real one is
  const fake = new MessageEvent('message', { data: 1 });
  expect(fake.isTrusted).toBe(false);
});
