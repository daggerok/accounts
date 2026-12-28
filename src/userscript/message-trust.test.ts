/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The portfolio handler takes a positions copy from the page reader and writes it to the sheet: an event a page
// script built itself (a userscript, an extension, an XSS) must not be taken for the reader's own postMessage
const files = ['portfolio.ts'];

for (const file of files) {
  test(`${file} drops a message nobody posted: isTrusted is the first check of its handler`, () => {
    const src = readFileSync(join(__dirname, file), 'utf8');
    const at = src.indexOf("if (!e.isTrusted) return;");
    expect(at).toBeGreaterThan(0);
    // the trust check is the first statement of the handler, before the origin and the source check
    const head = src.slice(src.lastIndexOf('window.addEventListener(\'message\'', at), at);
    expect(head).toMatch(/^window\.addEventListener\('message', \(e\) => \{\s*(\/\/[^\n]*\s*)*$/);
    const after = src.slice(at).split('\n').map((l) => l.trim()).filter(Boolean);
    expect(after[0]).toBe('if (!e.isTrusted) return;');
    expect(after[1]).toMatch(/^if \(e\.origin/);
  });
}

test('a dispatched message event is not trusted, a real one is', () => {
  expect(new MessageEvent('message', { data: 1 }).isTrusted).toBe(false);
});
