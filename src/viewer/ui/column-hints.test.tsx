/// <reference types="bun" />
/// <reference lib="esnext" />
// Every column says what it shows (owner 2026-12-09: "How for example I can know what is SEC yield? and how for example I
// can see the difference of SEC yield and dist yield?"): the hint of each column of Positions, Activity and ADP Activity
// is more than its name, in English and in Russian, so a new column cannot come back without an explanation
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { lang, loadRu } from '../app/i18n';
import { COLS as activityCols } from './Activity';
import { COLS as adpCols } from './AdpHistoryTable';
import { filterColumns } from '../app/columns';
import { COLUMNS } from './position-cols';

beforeAll(() => loadRu());
afterAll(() => lang.set('en'));

// columns whose name says it all; keep it tiny (it is empty now: every column explains itself)
const SELF_EXPLAINING: string[] = [];

const all = () => [
  ...COLUMNS().map((c) => ({ id: `positions:${c.key}`, label: c.label, full: c.full, hint: c.hint })),
  ...activityCols([]).map((c) => ({ id: `activity:${c.key}`, label: c.label, full: undefined, hint: c.hint })),
  ...adpCols([]).map((c) => ({ id: `adpActivity:${c.key}`, label: c.label, full: undefined, hint: c.hint })),
];
const words = (s: string) => s.trim().split(/\s+/).length;
// no hint, a hint that is the name again, or a few words that only spell the name out ("Avg. volume (10 day)")
const unexplained = () => all().filter((c) => SELF_EXPLAINING.indexOf(c.id) < 0)
  .filter((c) => !c.hint || [c.label, c.full].some((n) => n && n.trim().toLowerCase() === c.hint!.trim().toLowerCase()) || words(c.hint) < 6)
  .map((c) => c.id);

test('every column has a hint that says more than its name, in English', () => {
  lang.set('en');
  expect(all().length).toBeGreaterThan(120);
  expect(unexplained()).toEqual([]);
});

test('and in Russian', () => {
  lang.set('ru');
  expect(unexplained()).toEqual([]);
  lang.set('en');
});

test('SEC yield and Dist. rate say what they are and how they differ, in both languages', () => {
  lang.set('en');
  const hint = (key: string) => COLUMNS().find((c) => c.key === key)!.hint!;
  expect(hint('secYield')).toStartWith('SEC yield: the standardized 30-day yield the SEC prescribes for funds');
  expect(hint('secYield')).toContain('stocks have none');
  expect(hint('distRate')).toStartWith("Dist. rate (Fidelity's distribution yield): the latest payment per share times the payments a year, divided by today's price");
  const differ = "A Dist. rate far above the SEC yield means the payouts come from more than the fund's income (option income, return of capital), typical for covered-call funds";
  expect([hint('secYield'), hint('distRate')].every((h) => h.endsWith(differ))).toBe(true);
  lang.set('ru');
  expect(hint('secYield')).toStartWith('SEC yield: стандартная 30-дневная доходность фонда');
  expect(hint('distRate')).toStartWith('Ставка выплат (distribution yield у Fidelity)');
  lang.set('en');
});

test('the search of the columns window finds the return and dividend columns by the words the owner uses (2026-12-22)', () => {
  const found = (q: string) => filterColumns(COLUMNS(), q).map((c) => c.key);
  ['en', 'ru'].forEach((l) => {
    lang.set(l as 'en' | 'ru');
    expect(found('xirr')).toEqual(expect.arrayContaining(['xirr1y', 'xirr2y', 'xirr3y', 'xirr5y', 'xirr10y', 'xirrAll']));
    expect(found('twr')).toEqual(expect.arrayContaining(['twr1y', 'twr2y', 'twr3y', 'twr5y', 'twr10y', 'twrAll']));
    expect(found('avg cost')).toContain('avgCost');
    expect([found('adjusted cb'), found('fd yield'), found('yoc'), found('avg dgr'), found('min dgr')].map((k) => k[0])).toEqual(['adjCost', 'fdYield', 'yoc', 'avgDgr5y', 'minDgr5y']);
  });
  lang.set('en');
});
