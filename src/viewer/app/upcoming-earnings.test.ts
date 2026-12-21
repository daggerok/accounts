/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { asDivWhen, earningsOn, upcomingEarnings } from './dividends';

const pos = (symbol: string, date: string | undefined, kind: Position['kind'] = 'position', account = 'A'): Position =>
  ({ account, kind, symbol, description: '', quantity: 1, fields: date === undefined ? {} : { earnings_announcement_date: date } });

describe('earningsOn', () => {
  test('reads ISO and the site spelling, nothing else', () => {
    expect(earningsOn(pos('X', '2027-02-05'))).toBe('2027-02-05');
    expect(earningsOn(pos('X', 'Feb-5-2027'))).toBe('2027-02-05');
    expect(earningsOn(pos('X', 'Feb-05-2027'))).toBe('2027-02-05');
    expect(earningsOn(pos('X', '--'))).toBeUndefined();
    expect(earningsOn(pos('X', undefined))).toBeUndefined();
  });
});

describe('upcomingEarnings', () => {
  const today = '2027-01-10';
  test('keeps today and the window, drops past and later, soonest first then by symbol', () => {
    const ps = [pos('BBB', '2027-01-20'), pos('AAA', '2027-01-20'), pos('TODAY', today), pos('OLD', '2027-01-09'), pos('FAR', '2027-03-01'), pos('NONE', undefined)];
    expect(upcomingEarnings(ps, today, '2027-02-09').map((u) => u.symbol)).toEqual(['TODAY', 'AAA', 'BBB']);
  });
  test('one line per symbol across accounts, only securities', () => {
    const ps = [pos('AAA', '2027-01-20', 'position', 'A'), pos('AAA', '2027-01-20', 'position', 'B'), pos('CASH', '2027-01-20', 'core')];
    expect(upcomingEarnings(ps, today, '2027-02-09').map((u) => u.symbol)).toEqual(['AAA']);
  });
});

test('asDivWhen keeps the three kinds and falls back to upcoming', () => {
  expect(['upcoming', 'earnings', 'past', 'x', undefined].map(asDivWhen)).toEqual(['upcoming', 'earnings', 'past', 'upcoming', 'upcoming']);
});
