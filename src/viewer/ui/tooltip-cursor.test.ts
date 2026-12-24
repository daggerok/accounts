/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The ? cursor of everything with a tooltip is one rule of index.css (owner 2026-12-22), never a class on each use
import { expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

test('the rule stands in index.css and no component sets the ? cursor itself', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  expect(css).toContain(':where([data-tips]) { cursor: help; }');
  expect(css).toMatch(/\[title\].*cursor: help/);
  const own = readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && readFileSync(join(__dirname, f), 'utf8').includes('cursor-help'));
  expect(own).toEqual([]);
});

// the trial rule (owner 2026-12-23), read out of index.css: which elements get the ?
const trialRule = (): string => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const at = css.indexOf(':where(button, a[href], [role=button], summary):where(');
  return css.slice(at, css.indexOf('{ cursor: help; }', at)).trim();
};

test('an enabled button or link with a tooltip has the ?, one without or switched off has not', () => {
  GlobalRegistrator.register();
  try {
    document.body.innerHTML = `
      <button id="yes-title" class="cursor-pointer" title="t"></button><a id="yes-link" href="#x" title="t"></a><button id="yes-tb" class="tb" title="t"></button>
      <button id="yes-tips" data-tips></button><span data-tips><button id="yes-head"></button></span><button><b id="yes-inside" title="t"></b></button>
      <button id="no-plain"></button><button id="no-empty" title=""></button><a id="no-link" href="#x"></a><button id="no-off" title="t" disabled></button>
      <button id="no-aria" title="t" aria-disabled="true"></button><button id="no-grab" class="cursor-grab" title="t"></button><input id="no-input" title="t">`;
    const got = Array.from(document.querySelectorAll(trialRule())).map((e) => e.id).sort();
    expect(got).toEqual(Array.from(document.querySelectorAll('[id^=yes]')).map((e) => e.id).sort());
  } finally {
    void GlobalRegistrator.unregister();
  }
});

test('the trial rule stands outside the layers, so cursor-pointer and .tb do not beat it', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
  const before = css.slice(0, css.indexOf('/* trial (owner 2026-12-23')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"/g, '');
  expect(before.length).toBeGreaterThan(100);
  expect(before.split('{').length).toBe(before.split('}').length);
});

test('whatever opens a drawn tooltip carries data-tips', () => {
  const missing = readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).filter((f) => {
    const s = readFileSync(join(__dirname, f), 'utf8');
    return /<(Tip|ChartTip)\s/.test(s) && !s.includes('data-tips');
  });
  expect(missing).toEqual(['TypedHead.tsx']); // a filter field: the text cursor
});

// what has a tooltip can be selected (owner 2026-12-24), read out of index.css like the cursor rule
test('a tooltip host and its text are selectable, its icons, drag handles and charts are not', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const at = css.indexOf('html :is([title]:not([title=""]),[data-tips])');
  const rule = css.slice(at, css.indexOf('{-webkit-user-select:text;user-select:text}', at)).trim();
  GlobalRegistrator.register();
  try {
    document.body.innerHTML = `
      <h2><button id="yes-title" data-tips>Demo</button></h2><div id="yes-row" title="t"><span id="yes-inside">1</span></div><table><tr><th data-tips id="yes-th"><button id="yes-head">Line</button></th></tr></table>
      <button id="no-plain">x</button><button class="tb" id="no-tb" title="t"></button><button class="cursor-grab" id="no-grab" title="t"></button><div data-tips data-chart id="no-chart"><span id="no-tick">1</span></div>
      <span title="t" id="yes-host"><svg id="no-svg"></svg><i aria-hidden="true" id="no-hidden"></i><span class="select-none" id="no-logo">Demo</span></span>`;
    const got = Array.from(document.querySelectorAll(rule)).map((e) => e.id).filter(Boolean).sort();
    expect(got).toEqual(Array.from(document.querySelectorAll('[id^=yes]')).map((e) => e.id).sort());
  } finally {
    void GlobalRegistrator.unregister();
  }
});
