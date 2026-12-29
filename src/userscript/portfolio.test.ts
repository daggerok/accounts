/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { planRead, readNotice } from './portfolio';
import { fidelityChanged, positionsRead, siteOutage, VIEW_MISSING } from '../shared/notice-words';
import { setsAfterRead } from './sheets-gm';

const NOW = 1_000_000;
const TEN_MIN = 10 * 60_000;

test('planRead: a sync or a first read writes the sheet and tells the viewer, with every set', () => {
  const plan = planRead({ store: true, wasAsked: true, first: false, watching: true, now: NOW, lastWrite: 0, accounts: 2, positions: 30, asOf: '2026-12-28', broken: [] });
  expect(plan.write).toBe(true);
  expect(plan.told).toBe(true);
  expect(plan.sets).toEqual(setsAfterRead(true));
  expect(plan.sets.length).toBeGreaterThan(2);
  expect(plan.run).toEqual({ status: 'done', at: NOW, accounts: 2, positions: 30, message: '2026-12-28' });
  // a first read of a page is worth a notice even when the viewer did not ask
  expect(planRead({ store: true, wasAsked: false, first: true, watching: false, now: NOW, lastWrite: 0, accounts: 1, positions: 5, asOf: null, broken: [] }).told).toBe(true);
});

test('planRead: a watched read between two syncs writes nothing and says nothing', () => {
  const plan = planRead({ store: true, wasAsked: false, first: false, watching: true, now: NOW, lastWrite: NOW - 1_000, accounts: 2, positions: 30, asOf: null, broken: [] });
  expect(plan.write).toBe(false);
  expect(plan.sets).toEqual([]);
  expect(plan.told).toBe(false);
  // off watch a read writes right away
  expect(planRead({ store: true, wasAsked: false, first: false, watching: false, now: NOW, lastWrite: NOW - 1_000, accounts: 2, positions: 30, asOf: null, broken: [] }).write).toBe(true);
  // watched, but the last write is 10 minutes old
  expect(planRead({ store: true, wasAsked: false, first: false, watching: true, now: NOW, lastWrite: NOW - TEN_MIN, accounts: 2, positions: 30, asOf: null, broken: [] }).write).toBe(true);
});

test('planRead: rows that cannot be trusted are kept out of the stored copy and the sheet, and the run says failed', () => {
  const plan = planRead({ store: false, wasAsked: true, first: false, watching: true, now: NOW, lastWrite: 0, accounts: 2, positions: 30, asOf: null, broken: ['grid.fields', 'grid.dates'] });
  expect(plan.store).toBe(false);
  expect(plan.write).toBe(false);
  expect(plan.sets).toEqual([]);
  expect(plan.told).toBe(true);
  expect(plan.run).toEqual({ status: 'failed', at: NOW, message: 'Fidelity changed: grid.fields, grid.dates' });
});

test('readNotice: the site outage wins over a broken read, and a read with no reason to speak is silent', () => {
  const quiet = readNotice({ outage: '', problems: [], viewMissing: false, told: false, saved: false, accounts: 2, positions: 30, outageDue: true, viewDue: true });
  expect(quiet).toBeNull();
  const told = readNotice({ outage: '', problems: [], viewMissing: false, told: true, saved: true, accounts: 2, positions: 30, outageDue: true, viewDue: true });
  expect(told).toEqual({ level: 'ok', words: positionsRead(2, 30, true) });
  // the site's own banner is never "Fidelity changed", even with error findings
  const outage = readNotice({ outage: 'Fidelity is having a problem', problems: ['grid.fields'], viewMissing: false, told: true, saved: false, accounts: 2, positions: 30, outageDue: true, viewDue: false });
  expect(outage).toEqual({ level: 'warning', words: siteOutage('Fidelity', 'Fidelity is having a problem') });
  // an outage already told is not told again
  expect(readNotice({ outage: 'x', problems: [], viewMissing: false, told: true, saved: false, accounts: 2, positions: 30, outageDue: false, viewDue: false })).toBeNull();
});

test('readNotice: a broken read is an error, and the missing view is said once a day', () => {
  const broken = readNotice({ outage: '', problems: ['grid.fields'], viewMissing: false, told: true, saved: false, accounts: 2, positions: 30, outageDue: false, viewDue: false });
  expect(broken).toEqual({ level: 'error', words: fidelityChanged(['grid.fields']) });
  expect(readNotice({ outage: '', problems: [], viewMissing: true, told: true, saved: false, accounts: 2, positions: 30, outageDue: false, viewDue: false })).toBeNull();
  expect(readNotice({ outage: '', problems: [], viewMissing: true, told: true, saved: false, accounts: 2, positions: 30, outageDue: false, viewDue: true })).toEqual({ level: 'warning', words: VIEW_MISSING });
});
