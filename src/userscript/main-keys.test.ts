/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// main.ts runs the script when imported, so it is read as text here
test('every Tampermonkey key of the script is in the list moved from the earlier name', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => join(__dirname, f)).concat(join(__dirname, '../shared/notice.ts'));
  // the names of the constants that hold a key of ours kept with a dot (the Tampermonkey ones; the dashed ones are localStorage)
  const declared = new Set<string>();
  files.forEach((f) => Array.from(read(f).matchAll(/\bconst ([A-Z_]+_KEY) = 'accounts\.[A-Za-z]+'/g)).forEach((m) => declared.add(m[1]!)));
  const list = /export const STORED_KEYS: readonly string\[\] = \[([^\]]+)\]/.exec(read(join(__dirname, 'main.ts')))![1]!.split(',').map((s) => s.trim());
  expect(declared.size).toBeGreaterThan(20);
  // the saved login alone is not moved: its earlier copy is dropped unread
  expect(Array.from(declared).filter((k) => list.indexOf(k) < 0)).toEqual(['LOGIN_KEY', 'ADP_LOGIN_KEY']);
  expect(read(join(__dirname, 'main.ts'))).toContain('gmDelete(`${EARLIER_NAME}.login`);');
  expect(list.filter((k) => !declared.has(k))).toEqual([]);
});

// the viewer's bridge and what the roles share (main.ts picks the role)
const bridge = () => readFileSync(join(__dirname, 'viewer-bridge.ts'), 'utf8');
const common = () => readFileSync(join(__dirname, 'common.ts'), 'utf8');

test('the log of the notifications map is sent to the viewer and goes on Full reset and on Clear map', () => {
  const main = bridge();
  const forget = /accounts:forget' && fromThisPage\(e\)\) \[([^\]]+)\]/.exec(main)![1]!.split(',').map((s) => s.trim());
  expect(forget).toContain('NOTICE_LOG_KEY');
  expect(main).toContain("gmWatch(NOTICE_LOG_KEY, postNoticeLog)");
  expect(main).toContain("'accounts:notice-log-clear' && fromThisPage(e)) gmDelete(NOTICE_LOG_KEY)");
  // recorded before the 🔔 switch is asked: the map gets every notice, the popup only while on
  const announce = /function announceNotice[\s\S]*?\n}/.exec(common())![0];
  expect(announce.indexOf('NOTICE_LOG_KEY')).toBeLessThan(announce.indexOf('NOTIFY_KEY'));
});

test('the audit of the actions is sent to the viewer at hello and at every change, and goes on Full reset', () => {
  const main = bridge();
  const forget = /accounts:forget' && fromThisPage\(e\)\) \[([^\]]+)\]/.exec(main)![1]!.split(',').map((s) => s.trim());
  expect(forget).toContain('ACTION_LOG_KEY');
  expect(main).toContain('gmWatch(ACTION_LOG_KEY, postActionLog)');
  expect(main).toContain('postNoticeLog(); postActionLog(); }');
  // every panel writes its lines down: no badge is mounted outside audited()
  const roles = ['portfolio.ts', 'login.ts', 'mykplan.ts', 'workforce.ts'].map((f) => readFileSync(join(__dirname, f), 'utf8')).join('\n');
  expect(roles.match(/mountBadge\(/g)!.length).toBeGreaterThan(3);
  expect(roles.match(/mountBadge\(/g)!.length).toBe(roles.match(/audited\(mountBadge\(/g)!.length);
});
