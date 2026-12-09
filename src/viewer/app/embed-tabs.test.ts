/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { activeTab, headTabs, hostHead, hostTab, MAX_TABS, readEmbedTabs, sameTabs, type EmbedTabs } from './embed-tabs';

const PAGES = 'https://daggerok.github.io';
const TWO = [{ id: 'income', label: 'Income Statement' }, { id: 'dcf', label: 'DCF' }];
const msg = (over: Record<string, unknown>): Record<string, unknown> => ({ source: 'stocks-embed', ticker: 'ZZZQ', name: 'Made Up Markets, Inc.', tabs: TWO, active: 'dcf', hosted: false, ...over });

test('the tabs of a Stocks embed message: name, tabs, active and hosted', () => {
  expect(readEmbedTabs(msg({}), PAGES, 'zzzq', PAGES)).toEqual({ name: 'Made Up Markets, Inc.', tabs: TWO, active: 'dcf', hosted: false });
  expect((readEmbedTabs(msg({ hosted: true }), PAGES, 'ZZZQ', PAGES) as EmbedTabs).hosted).toBe(true);
  expect((readEmbedTabs(msg({ hosted: 'yes' }), PAGES, 'ZZZQ', PAGES) as EmbedTabs).hosted).toBe(false);
});

test('another origin, source or shape gives null; another ticker gives away', () => {
  expect(readEmbedTabs(msg({}), 'https://evil.example', 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedTabs(msg({ source: 'other' }), PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedTabs(msg({ tabs: 'x' }), PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedTabs({ source: 'stocks-embed', ticker: 'ZZZQ', state: 'ready' }, PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedTabs(null, PAGES, 'ZZZQ', PAGES)).toBeNull();
  expect(readEmbedTabs(msg({ ticker: 'QQQZ' }), PAGES, 'ZZZQ', PAGES)).toBe('away');
});

test('bad, empty and repeated tabs are dropped, labels trimmed, active only one of the kept ids', () => {
  const r = readEmbedTabs(msg({ tabs: [{ id: 'income', label: 'Income' }, { id: 'Bad Id', label: 'x' }, { id: 'dcf', label: '' }, { id: 'income', label: 'Again' }, null, { id: 'tam', label: '  TAM  ' }] }), PAGES, 'ZZZQ', PAGES) as EmbedTabs;
  expect(r.tabs).toEqual([{ id: 'income', label: 'Income' }, { id: 'tam', label: 'TAM' }]);
  expect(r.active).toBe('');
  expect((readEmbedTabs(msg({ active: 'chart' }), PAGES, 'ZZZQ', PAGES) as EmbedTabs).active).toBe('');
});

test('the name is a string of at most 120 characters, at most MAX_TABS tabs', () => {
  expect((readEmbedTabs(msg({ name: 7 }), PAGES, 'ZZZQ', PAGES) as EmbedTabs).name).toBe('');
  expect((readEmbedTabs(msg({ name: 'x'.repeat(200) }), PAGES, 'ZZZQ', PAGES) as EmbedTabs).name.length).toBe(120);
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `s${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + (i % 26))}`, label: `S${i}` }));
  const r = readEmbedTabs(msg({ tabs: many }), PAGES, 'ZZZQ', PAGES) as EmbedTabs;
  expect(r.tabs.length).toBe(MAX_TABS);
  expect(r.tabs[r.tabs.length - 1].id).toBe('sax');
});

test('the host messages, the head pills only once hosted, the same tabs', () => {
  expect(hostHead('zzzq')).toEqual({ source: 'stocks-host', ticker: 'ZZZQ', head: 'tabs', top: 'scroll', bars: 'host' });
  expect('switches' in hostHead('zzzq')).toBe(false);
  expect(hostHead('amgn', true).switches).toBe('host');
  expect(hostTab('zzzq', 'dcf')).toEqual({ source: 'stocks-host', ticker: 'ZZZQ', tab: 'dcf' });
  const shown: EmbedTabs = { name: '', tabs: TWO, active: 'dcf', hosted: true };
  expect(headTabs(null)).toEqual([]);
  expect(headTabs({ ...shown, hosted: false })).toEqual([]);
  expect(headTabs(shown)).toEqual(TWO);
  expect(sameTabs(shown, { ...shown, tabs: [...TWO] })).toBe(true);
  expect(sameTabs(shown, { ...shown, active: 'income' })).toBe(false);
  expect(sameTabs(null, null)).toBe(true);
});

test('the section shown as chosen: the one the page says, else the first, none without tabs', () => {
  const shown: EmbedTabs = { name: 'Made Up, Inc.', tabs: TWO, active: 'dcf', hosted: true };
  expect(activeTab(shown)).toBe('dcf');
  expect(activeTab({ ...shown, active: '' })).toBe('income');
  expect(activeTab({ ...shown, hosted: false })).toBe('');
  expect(activeTab(null)).toBe('');
});
