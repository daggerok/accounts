/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// review FIN10: rollover rows are transfers in, and each fund of a window adds up (made-up funds and amounts only)
import { expect, test } from 'bun:test';
import { adpFlows, adpIn, adpStoreFromRows, adpTotals, balanceGaps, kindOf, parseAdpStore, parseWindow, readAdpHistory } from './mykplan';
import { page, row } from '../fixtures/mykplan-pages';
import { adpGaps, NOTICE_KEYS } from '../notice-words';
import { CLAUSES } from '../contract';

const URL = 'https://mykplan.adp.com/ParticipantSecure_Net/TransactionHistoryPrint.aspx';
// a month with a rollover from another plan: 2,000 + 50 + 20,000 + 10 = 22,060
const ROLLED = page([
  row('DEMO INDEX FUND', '10/1/2026', '', 'Beginning Balance', '100.000', '20.0000', '$2,000.00'),
  row('', '10/9/2026', '10/09/2026', 'Contribution - Employee Roth 401k', '2.500', '20.0000', '$50.00'),
  row('', '10/12/2026', '', 'Contribution - Rollover', '1000.000', '20.0000', '$20,000.00'),
  row('', '10/31/2026', '', 'Market Value Change', '', '', '$10.00'),
  row('', '10/31/2026', '', 'Ending Balance', '1102.500', '20.0091', '$22,060.00'),
]);
// a row of a type nobody knows moved 500 into the second fund; the first fund adds up
const UNKNOWN = page([
  row('DEMO INDEX FUND', '10/1/2026', '', 'Beginning Balance', '100.000', '20.0000', '$2,000.00'),
  row('', '10/31/2026', '', 'Market Value Change', '', '', '($5.00)'),
  row('', '10/31/2026', '', 'Ending Balance', '100.000', '19.9500', '$1,995.00'),
  row('OTHER DEMO FUND', '10/1/2026', '', 'Beginning Balance', '10.000', '10.0000', '$100.00'),
  row('', '10/20/2026', '', 'Plan Merger Credit', '50.000', '10.0000', '$500.00'),
  row('', '10/31/2026', '', 'Ending Balance', '60.000', '10.0000', '$600.00'),
]);

test('a rollover in any spelling is a transfer in, not the employer\'s and not other', () => {
  expect(kindOf('Contribution - Rollover')).toEqual({ kind: 'transferIn', source: '' });
  expect(kindOf('Rollover Contribution')).toEqual({ kind: 'transferIn', source: '' });
  expect(kindOf('Roth Rollover In')).toEqual({ kind: 'transferIn', source: '' });
  // the others stay as they were
  expect(kindOf('Contribution - Employer Match w/vesting')).toEqual({ kind: 'contribution', source: 'match' });
  expect(kindOf('Transfer In')).toEqual({ kind: 'transferIn', source: '' });
});

test('a rollover is money from outside: in the flows, never in the employer\'s money or the earnings', () => {
  const rows = parseWindow(ROLLED)!.rows;
  expect(adpTotals(rows)).toEqual({ mine: 50, employer: 0, dividends: 0 });
  expect(adpIn(rows, '2026-10-01', '2026-10-31')).toEqual({ roth: 50, pretax: 0, employer: 0, dividends: 0 });
  expect(adpFlows(rows)).toEqual([{ date: '2026-10-09', net: 50 }, { date: '2026-10-12', net: 20000 }]);
  // and the month adds up with it
  expect(parseWindow(ROLLED)!.gaps).toEqual([]);
});

test('rows stored before the rule take today\'s kind when read back; unknown types keep theirs', () => {
  const stored = [
    { date: '2026-10-12', fund: 'F', type: 'Contribution - Rollover', kind: 'contribution' as const, source: '' as const, net: 20000 },
    { date: '2026-10-15', fund: 'F', type: 'Mystery Row', kind: 'dividend' as const, net: 1 },
  ];
  expect(adpStoreFromRows(stored, 'at')!.rows.map((r) => r.kind)).toEqual(['transferIn', 'dividend']);
  const kept = parseAdpStore({ version: 1, at: 'x', through: '2026-10-31', rows: stored });
  expect(kept!.rows.map((r) => r.kind)).toEqual(['transferIn', 'dividend']);
});

test('the check line: beginning + known rows + market value change = ending, per fund, to the cent', () => {
  const win = parseWindow(UNKNOWN)!;
  expect(win.rows.map((r) => r.kind)).toEqual(['other']);
  expect(win.gaps).toEqual([{ fund: 'OTHER DEMO FUND', gap: 500 }]);
  // a fund without both balance lines, or a cent of rounding, is not a gap
  expect(balanceGaps([{ fund: 'A', moved: 5, market: 0, end: 5 }, { fund: 'B', begin: 1, moved: 0.004, market: 0, end: 1 }])).toEqual([]);
  expect(balanceGaps([{ fund: 'C', begin: 100, moved: 10, market: -2.5, end: 100 }])).toEqual([{ fund: 'C', gap: -7.5 }]);
});

test('the history read hands over the gaps with their window', async () => {
  const read = await readAdpHistory(null, '2026-10-31', async (from) => ({ url: URL, html: from === '2026-10-01' ? UNKNOWN : '<html><body>No activity</body></html>' }), () => 'now');
  expect(read.gaps).toEqual([{ fund: 'OTHER DEMO FUND', gap: 500, from: '2026-10-01', to: '2026-10-31' }]);
});

test('the notice of a gap: title, one line a fund (three at most), the reason; every line is translated', () => {
  const g = { fund: 'F', from: '2026-10-01', to: '2026-10-31', gap: '$500.00' };
  const words = adpGaps([g, g, g, g]);
  expect(words).toHaveLength(5);
  expect(words[1]).toEqual({ key: '{fund}, {from} to {to}: {gap} not explained by its rows', params: g });
  words.forEach((w) => expect(NOTICE_KEYS).toContain(w.key));
  expect(CLAUSES.some((c) => c.id === 'adp.balance')).toBe(true);
});
