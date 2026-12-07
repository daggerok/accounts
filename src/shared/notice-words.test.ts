/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { freshNotice, makeNotice } from './notice';
import { NOTICE_KEYS, NOTICE_LINES, NO_POSITIONS, NO_READER, SHEETS_WAITING, adpDaysDone, adpDaysStart, adpRead, adpSiteDown, workforceRead, balancesRead, loginNotForm, loginTooSoon, perfRead, taxSummaryRead, betasFailed, betasRead, rangesFailed, rangesRead, fidelityChanged, jobFailed, lines, positionsRead, say, sheetWaitsAllow, sheetsFailed, transactionsFailed, transactionsRead, wordsOf } from './notice-words';
import { RU } from '../viewer/app/i18n/ru';

describe('notification words', () => {
  test('one item a line: what happened, then each number; a job that reached the sheet is titled by the sheet', () => {
    expect(lines(positionsRead(6, 1090, true))).toEqual(['Google Sheets updated', 'Accounts: 6', 'Positions: 1,090']);
    expect(lines(positionsRead(1, 1, false))).toEqual(['Positions updated', 'Accounts: 1', 'Positions: 1']);
    expect(say(positionsRead(1, 1, false))).toBe('Positions updated\nAccounts: 1\nPositions: 1');
  });

  test('the other jobs', () => {
    expect(lines(balancesRead(4, 6, false))).toEqual(['Daily balances updated', 'Accounts: 4 of 6']);
    // something new: only what is new, never the totals just read again (owner 2026-12-07)
    expect(lines(transactionsRead(18005, 5))).toEqual(['Transactions updated', 'New transactions: 5']);
    expect(lines(balancesRead(6, 6, true))).toEqual(['Google Sheets updated', 'Daily balances, accounts: 6 of 6']);
    expect(lines(betasRead(210, 217, true))).toEqual(['Google Sheets updated', 'Betas: 210 of 217']);
    // nothing new: one line with what was counted (owner 2026-12-07: "combine in one line")
    expect(lines(transactionsRead(18000, 0))).toEqual(['Transactions checked: nothing new, 18,000 rows']);
    expect(lines(adpRead(839, 0))).toEqual(['401k history checked: nothing new, 839 rows']);
    expect(lines(adpRead(842, 3))).toEqual(['401k history updated', 'New rows: 3']);
    expect(lines(adpRead(837, -2))).toEqual(['401k history updated', 'Rows no longer there: 2']);
    const none = { payDates: 0, lastPayDate: '', w2: 0, years: [] };
    expect(lines(workforceRead(none, 4, 3))).toEqual(['Pay statements checked: nothing new, 4 years, W-2 forms: 3']);
    expect(lines(workforceRead({ ...none, payDates: 1, lastPayDate: '2026-12-05' }, 4, 3))).toEqual(['Pay statements updated', 'New pay statements: 1, the last on 2026-12-05']);
    expect(lines(workforceRead({ ...none, w2: 1, years: ['2025'] }, 4, 4))).toEqual(['Pay statements updated', 'New W-2 forms: 1', 'Amounts changed: 2025']);
    expect(lines(betasRead(210, 217, false))).toEqual(['Betas updated', 'Found: 210 of 217']);
    expect(lines(rangesRead(4, 5, true))).toEqual(['Google Sheets updated', 'Price ranges of funds: 4 of 5']);
    expect(lines(rangesRead(4, 5, false))).toEqual(['Price ranges of funds updated', 'Found: 4 of 5']);
    expect(lines(rangesFailed(3, 5, ['ranges.chart']))).toEqual(['Price ranges update failed', 'Found: 3 of 5', 'Failed: ranges.chart']);
    expect(lines(jobFailed('ranges', new Error('HTTP 500')))).toEqual(['Price ranges read failed', 'HTTP 500']);
    expect(lines(jobFailed('positions', new Error('no grid')))).toEqual(['Positions update failed', 'no grid']);
    expect(say(sheetsFailed('x'.repeat(500))).length).toBeLessThan(260);
    expect(lines(sheetsFailed(new Error('403 forbidden')))).toEqual(['Google Sheets update failed', '403 forbidden']);
    expect(lines(fidelityChanged(['no POSITION rows', 'no POSITION rows', 'a new row kind: HOLDING']))).toEqual(['Fidelity changed something this script reads', 'no POSITION rows', 'a new row kind: HOLDING', 'Details are in ⚙️ Settings of the viewer']);
  });

  test('no line is glued from several things and no notice is longer than the popup holds', () => {
    const all = [positionsRead(6, 1090, true), balancesRead(6, 6, true), transactionsRead(10, 1), transactionsRead(10, 0), adpRead(9, 1), adpRead(9, 0), adpDaysStart(880, '2023-07-05'), adpDaysDone(860, '2023-07-05'), transactionsFailed(2), adpSiteDown('noPrice'), adpSiteDown('trouble'), loginTooSoon('ADP', 10), loginNotForm('ADP'), perfRead(6, '2026-11-27', true), perfRead(6, '2026-11-27', false), jobFailed('performance', 'x'), taxSummaryRead(4, '2025, 2026', true), taxSummaryRead(4, '2026', false), jobFailed('taxSummary', 'x'), betasRead(1, 2, true), betasFailed(1, 2, ['betas.etf']), jobFailed('page', 'x'), fidelityChanged(['POSITION.qty is gone', 'a', 'b', 'c', 'd', 'e']), SHEETS_WAITING, sheetsFailed('x'), sheetWaitsAllow('…abc123'), NO_READER, NO_POSITIONS];
    all.forEach((w) => {
      expect(w.length).toBeLessThanOrEqual(NOTICE_LINES);
      expect(wordsOf(JSON.parse(JSON.stringify(w)))).not.toBeNull();
      lines(w).forEach((s) => { expect(s).not.toContain('sheets:'); expect(s).not.toContain(' · '); expect(s).not.toContain(';'); expect(s.endsWith('.')).toBe(false); });
    });
  });

  test('every line has a Russian line with the same placeholders, and the viewer says it in Russian', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    NOTICE_KEYS.forEach((key) => { expect(RU[key], key).toBeString(); expect(holes(RU[key]!), key).toBe(holes(key)); });
    expect(lines(positionsRead(6, 1090, true), (key) => RU[key] ?? key, 'ru-RU').map((s) => s.replace(/\s/g, ' '))).toEqual(['Google Sheets обновлён', 'Счетов: 6', 'Позиций: 1 090']);
  });

  test('a notice carries its words next to the English text; broken words are dropped', () => {
    const now = 5_000_000;
    const n = freshNotice(makeNotice('ok', positionsRead(2, 30, false), now), now)!;
    expect(n.text).toBe('Positions updated\nAccounts: 2\nPositions: 30');
    expect(n.words).toEqual(positionsRead(2, 30, false));
    expect(freshNotice(JSON.stringify({ at: now, level: 'ok', text: 'x', words: [{ key: 5 }] }), now)).toEqual({ at: now, level: 'ok', text: 'x' });
    expect(wordsOf([{ key: 'a', params: { n: {} } }])).toBeNull();
    expect(wordsOf('nope')).toBeNull();
  });
});
