/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// One side inset for the navbar, the tabs panel, the cards and the panels (--panel-pad-x): 16 px on a phone, 24 from sm up
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHONE_QUERY } from './ui/useMedia';

const read = (file: string): string => readFileSync(join(__dirname, file), 'utf8');
const css = read('index.css');

test('the inset is 24 px, 16 on a phone of the same width the code uses', () => {
  expect(css).toContain(':root { --tb-size: 2.25rem; --panel-pad-x: 1.5rem;');
  expect(css).toContain(`@media ${PHONE_QUERY.replace('max-width: ', 'max-width:')}{:root{--panel-pad-x:1rem}}`);
});

test('the cards, the table edges, the navbar and the panels take it from the variable', () => {
  expect(css).toContain('.card{border-radius:1rem;border:1px solid #e2e8f0;background:#fff;padding:1.25rem var(--panel-pad-x);');
  expect(css).toContain('.pos-table tr>th:first-child,.pos-table tr>td:first-child{padding-left:var(--panel-pad-x)}');
  expect(css).toContain('.pos-table tr>th:last-child,.pos-table tr>td:last-child{padding-right:var(--panel-pad-x)}');
  for (const [file, mark] of [['ui/App.tsx', '<header '], ['ui/App.tsx', 'data-tabs-panel>'], ['ui/ScopeSummary.tsx', 'data-source-head>']]) {
    const line = read(file!).split('\n').find((l) => l.includes(mark!))!;
    expect(line).toContain('px-[var(--panel-pad-x)]');
    expect(line).not.toMatch(/[ :]px-\d/);
  }
});
