/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Tailwind reads the sources as text: a class glued to `${` is not found and its rule is left out of the css. That way the
// cards lost their wide-screen bottom padding and stood 16 px apart one under another beside 24 px between the columns (#850)
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const GLUED = /className=\{`[^`]*?[\w\])]\$\{/;

test('the check finds a glued class and passes a spaced one', () => {
  expect(GLUED.test("className={`one two${own ? ' self-start' : ''}`}")).toBe(true);
  expect(GLUED.test("className={`one two ${own ? 'self-start' : ''}`}")).toBe(false);
});

test('no class name is glued to ${', () => {
  const files = readdirSync(__dirname, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'));
  expect(files.length).toBeGreaterThan(50);
  expect(files.filter((f) => GLUED.test(readFileSync(join(__dirname, f), 'utf8')))).toEqual([]);
});
