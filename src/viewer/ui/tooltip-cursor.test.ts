/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The ? cursor of everything with a tooltip is one rule of index.css (owner 2026-12-22), never a class on each use
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

test('the rule stands in index.css and no component sets the ? cursor itself', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  expect(css).toContain(':where([data-tips]) { cursor: help; }');
  expect(css).toMatch(/\[title\].*cursor: help/);
  const own = readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && readFileSync(join(__dirname, f), 'utf8').includes('cursor-help'));
  expect(own).toEqual([]);
});

test('whatever opens a drawn tooltip carries data-tips', () => {
  const missing = readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).filter((f) => {
    const s = readFileSync(join(__dirname, f), 'utf8');
    return /<(Tip|ChartTip)\s/.test(s) && !s.includes('data-tips');
  });
  expect(missing).toEqual(['TypedHead.tsx']); // a filter field: the text cursor
});
