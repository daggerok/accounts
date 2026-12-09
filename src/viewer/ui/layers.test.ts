/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The z-index ladder (review CSS3, owner answer a): the order of the rungs, and no page-level z-index spelled by hand
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Z } from './layers';

const num = (cls: string): number => Number(/z-\[?(\d+)\]?/.exec(cls)![1]);

test('the rungs stand in the order: tabs, over, panel, windows, popups, tips', () => {
  const order = [Z.tabs, Z.over, Z.panel, Z.zoom, Z.notice, Z.tip].map(num);
  expect(order).toEqual([20, 30, 45, 50, 60, 70]);
  // the gutter scrollbars (index.css) stay under the tabs; the Settings panel is over them
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  const bars = Array.from(css.matchAll(/\.gutter-bar[^}]*z-index:\s*(\d+)|\[data-over-bars\][^}]*z-index:\s*(\d+)/g)).map((m) => Number(m[1] ?? m[2]));
  expect(bars.length).toBe(2);
  expect(Math.max(...bars)).toBeLessThan(num(Z.tabs));
});

test('the update bubble is under the Settings panel and the windows, the popups are over them', () => {
  const bubble = readFileSync(join(__dirname, 'ScriptUpdateBubble.tsx'), 'utf8');
  expect(bubble).toContain('${Z.over}');
  expect(num(Z.over)).toBeLessThan(num(Z.panel));
  expect(num(Z.over)).toBeLessThan(num(Z.zoom));
  expect(num(Z.notice)).toBeGreaterThan(num(Z.zoom));
});

test('no component spells a page-level z-index by hand: from z-20 up they come from layers.ts', () => {
  const stray: string[] = [];
  readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== 'layers.ts').forEach((f) => {
    const text = readFileSync(join(__dirname, f), 'utf8');
    for (const m of Array.from(text.matchAll(/(?<![\w-])z-(?:\[(\d+)\]|(\d+))(?![\w-])/g))) {
      if (Number(m[1] ?? m[2]) >= 20) stray.push(`${f}: ${m[0]}`);
    }
  });
  expect(stray).toEqual([]);
});
