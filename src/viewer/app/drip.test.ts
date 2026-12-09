/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Account, Position } from '../../shared/model';
import { sortPositions } from './position-columns';
import { perPayment, upcomingDividends } from './dividends';
import { DRIP_MARGIN, adjustedDrip, dripGap, dripMin, dripMinAdj, dripMinAdjUsd, dripToBuy, payoutParts, rowDripAdj, rowDripAdjUsd, securitiesBySymbol, symbolDrip } from './drip';

const acct = (number: string, extra: Partial<Account> = {}): Account => ({ number, name: number, group: 'G', asOf: 't', ...extra });

test('DRIP: shares or dollars to buy so the next payout buys 0.001 share, minus when it already does', () => {
  const pos = (extra: Partial<Position>): Position => ({ account: 'A', kind: 'position', symbol: 'X', description: '', lastPrice: 52.3, dividendAmount: 0.25, quantity: 0.1, fields: {}, ...extra });
  // 0.001 x $52.30 = $0.0523 -> 6 cents; 0.06 / 0.25 = 0.24 shares needed, plus the 0.001 share margin, 0.1 held
  expect(DRIP_MARGIN).toBe(0.001);
  expect(dripGap(pos({}))).toEqual({ shares: 0.141, usd: 7.38 }); // 0.141 x 52.30 = 7.3743, up to a cent
  expect(dripGap(pos({ quantity: 1 }))).toEqual({ shares: -0.759, usd: -39.7 });
  expect(dripGap(pos({ quantity: 0.24 }))).toEqual({ shares: 0.001, usd: 0.06 }); // the margin is still to buy
  expect(dripGap(pos({ quantity: 0.241 }))).toEqual({ shares: 0, usd: 0 }); // exactly enough, margin included
  expect(dripGap(pos({ lastPrice: 50, quantity: 0 }))).toEqual({ shares: 0.201, usd: 10.05 }); // $0.05 exactly, not 6 cents
  expect(dripGap(pos({ quantity: 0.2401 }))).toEqual({ shares: 0.001, usd: 0.06 }); // a tiny gap still rounds up
  // the dollars are the shares shown at the last price, up to a cent (owner: "DRIP $ and DRIP columns must be in sync")
  [0, 0.05, 0.1, 0.2, 0.2391, 0.24].forEach((quantity) => { const d = dripGap(pos({ quantity }))!; expect(d.usd).toBe(Math.ceil(d.shares * 52.3 * 100 - 1e-9) / 100); });
  expect(dripGap(pos({ dividendAmount: undefined }))).toBeNull();
  expect(dripGap(pos({ lastPrice: undefined }))).toBeNull();
  expect(dripGap(pos({ kind: 'core' }))).toBeNull();
  // no per-payment amount: the annual estimate split by the payments a year
  expect(perPayment(pos({ dividendAmount: undefined, estAnnualIncome: 4, quantity: 2, paymentFrequency: 'Quarterly' }))).toBe(0.5);
  expect(perPayment(pos({ dividendAmount: undefined, estAnnualIncome: 4, quantity: 2, paymentFrequency: 'Unknown' }))).toBeUndefined();
  // sorting by DRIP: the biggest buy first, no dividend last
  const ps = [pos({ symbol: 'ON', quantity: 1 }), pos({ symbol: 'NONE', dividendAmount: undefined }), pos({ symbol: 'BUY' })];
  expect(sortPositions(ps, 'drip', -1).map((p) => p.symbol)).toEqual(['BUY', 'ON', 'NONE']);
  expect(sortPositions(ps, 'dripUsd', 1).map((p) => p.symbol)).toEqual(['ON', 'BUY', 'NONE']);
});

test('DRIP of an upcoming dividend: per account, short accounts summed, else the smallest margin', () => {
  const acct = (number: string): Account => ({ number, name: number, group: 'G', asOf: '' });
  const pos = (account: string, quantity: number): Position => ({ account, kind: 'position', symbol: 'X', description: '', lastPrice: 52.3, dividendAmount: 0.25, quantity, exDate: '2026-11-28', fields: {} });
  // 0.24 shares make the 6 cents that buy 0.001 share at $52.30
  const ps = [pos('A', 0.1), pos('B', 0.2), pos('C', 1)];
  const accounts = [acct('A'), acct('B'), acct('C')];
  const [u] = upcomingDividends(ps, '2026-11-24');
  const parts = payoutParts(ps, accounts, u!);
  expect(parts.map((p) => p.drip?.shares)).toEqual([0.141, 0.041, -0.759]);
  expect(symbolDrip(parts)).toEqual({ shares: 0.182, usd: 9.53 }); // 7.38 + 2.15: bought in A and B
  expect(symbolDrip(parts.slice(2))).toEqual({ shares: -0.759, usd: -39.7 });
  const both = payoutParts([pos('A', 1), pos('C', 0.5)], accounts, upcomingDividends([pos('A', 1), pos('C', 0.5)], '2026-11-24')[0]!);
  expect(symbolDrip(both)?.shares).toBe(-0.259); // the closer margin of -0.759 and -0.259
  expect(symbolDrip([])).toBeNull();
  expect(dripToBuy([{ shares: 0.14, usd: 7.33 }, null, { shares: -1, usd: -50 }, { shares: 0.04, usd: 2.1 }])).toBe(9.43);
});

test('Min. DRIP: the fewest shares to hold, from the price and the dividend only; DRIP is it minus the shares held', () => {
  const pos = (extra: Partial<Position>): Position => ({ account: 'A', kind: 'position', symbol: 'X', description: '', lastPrice: 52.3, dividendAmount: 0.25, quantity: 0.1, fields: {}, ...extra });
  // 0.001 x $52.30 -> 6 cents; 0.06 / 0.25 = 0.24 shares, plus the 0.001 share margin, at $52.30 = $12.6043 -> $12.61
  expect(dripMin(pos({}))).toEqual({ shares: 0.241, usd: 12.61 });
  // the same whatever is held, in any account
  expect(dripMin(pos({ quantity: 7, account: 'B' }))).toEqual(dripMin(pos({})));
  // no dividend, price or security: nothing, like DRIP
  expect(dripMin(pos({ dividendAmount: undefined }))).toBeNull();
  expect(dripMin(pos({ lastPrice: 0 }))).toBeNull();
  expect(dripMin(pos({ kind: 'core' }))).toBeNull();
  // DRIP = Min. DRIP - shares held, within the rounding
  [0, 0.1, 0.2391, 0.24, 1, 3.5].forEach((quantity) => {
    const p = pos({ quantity });
    expect(Math.abs(dripMin(p)!.shares - quantity - dripGap(p)!.shares)).toBeLessThan(0.001);
  });
});

test('DRIP of a merged Positions line: every account\'s own number added up, plus and minus alike', () => {
  // the owner's example: the ticker needs 12 shares ($1.50 buys 0.001 share at $1,500, a payment is $0.125 a share), 12.001
  // with the margin
  const pos = (account: string, quantity: number, extra: Partial<Position> = {}): Position => ({ account, kind: 'position', symbol: 'X', description: '', lastPrice: 1500, dividendAmount: 0.125, quantity, fields: {}, ...extra });
  const a = dripGap(pos('A', 5));
  const b = dripGap(pos('B', 20));
  expect(a).toEqual({ shares: 7.001, usd: 10501.5 });
  expect(b).toEqual({ shares: -7.999, usd: -11998.5 });
  expect(symbolDrip([{ drip: a }, { drip: b }], 'all')).toEqual({ shares: -0.998, usd: -1497 });
  // the Upcoming dividends way keeps only the short account
  expect(symbolDrip([{ drip: a }, { drip: b }])).toEqual({ shares: 7.001, usd: 10501.5 });
  // an account that cannot tell adds nothing; none can tell: no number
  expect(symbolDrip([{ drip: a }, { drip: dripGap(pos('C', 3, { lastPrice: undefined })) }], 'all')).toEqual(a);
  expect(symbolDrip([{ drip: null }, { drip: null }], 'all')).toBeNull();
  // one account: its own dripGap, and no "-0" from a sum that comes to nothing
  const one = dripGap(pos('A', 0.3, { lastPrice: 52.3, dividendAmount: 0.25 }));
  expect(symbolDrip([{ drip: one }], 'all')).toEqual(one);
  expect(Object.is(symbolDrip([{ drip: { shares: 0.1, usd: 5 } }, { drip: { shares: -0.1, usd: -5 } }], 'all')!.shares, 0)).toBe(true);
});

test('payout parts over the symbol map are the same as over the positions', () => {
  const acct = (number: string): Account => ({ number, name: number, group: 'G', asOf: '' });
  const pos = (account: string, symbol: string, quantity: number, kind: Position['kind'] = 'position'): Position => ({ account, kind, symbol, description: '', lastPrice: 52.3, dividendAmount: 0.25, quantity, exDate: '2026-11-28', fields: {} });
  const ps = [pos('A', 'X', 0.1), pos('B', 'X', 0.2), pos('A', 'Y', 3), pos('A', 'X', 0.7), pos('C', 'X', 5, 'core'), pos('C', 'Y', 1)];
  const accounts = [acct('C'), acct('A'), acct('B')];
  const map = securitiesBySymbol(ps);
  expect(map.get('X')!.map((p) => p.quantity)).toEqual([0.1, 0.2, 0.7]); // the core row is not a security
  upcomingDividends(ps, '2026-11-24').forEach((u) => expect(payoutParts(map, accounts, u)).toEqual(payoutParts(ps, accounts, u)));
  expect(payoutParts(map, accounts, { ...upcomingDividends(ps, '2026-11-24')[0]!, symbol: 'GONE' })).toEqual([]);
});

test('Adj. min. DRIP: the threshold as an order, never shares worth under a dollar', () => {
  // $10 a share paying $0.20: 0.001 share is 1 cent, 0.05 share earns it, 0.051 with the margin, worth $0.51 -> 0.1 share, $1.00
  const cheap: Position = { account: 'A', kind: 'position', symbol: 'CHP', description: '', lastPrice: 10, dividendAmount: 0.2, quantity: 0, fields: {} };
  expect(dripMin(cheap)).toEqual({ shares: 0.051, usd: 0.51 });
  expect(dripMinAdj(cheap)).toEqual({ shares: 0.1, usd: 1 });
  expect(dripMinAdjUsd(cheap)).toBe(1);
  // a threshold already worth more than a dollar is the same adjusted
  const usual: Position = { ...cheap, lastPrice: 52.3, dividendAmount: 0.25 };
  expect(dripMinAdj(usual)).toEqual(dripMin(usual));
  expect(dripMinAdj({ ...cheap, dividendAmount: undefined })).toBeNull();
});

test('Adj. DRIP: a buy worth under a dollar is raised to the fewest shares worth a dollar (the owner\'s KO)', () => {
  // KO at $97.40 paying $0.53: 0.18968 share is the threshold with the margin, 0.18 is held, so DRIP says 0.01 share, $0.98
  const ko: Position = { account: 'A', kind: 'position', symbol: 'KO', description: '', lastPrice: 97.4, dividendAmount: 0.53, quantity: 0.18, fields: {} };
  expect(dripGap(ko)).toEqual({ shares: 0.01, usd: 0.98 });
  // 0.01 x 97.40 = $0.97 cannot be bought: 0.011 share can. Its dollars are what to type into the order: 0.011 x 97.40
  // = $1.0714, and an order of $1.07 would buy only 0.010 share, so $1.08
  expect(rowDripAdj(ko)).toEqual({ shares: 0.011, usd: 1.08 });
  expect(rowDripAdjUsd(ko)).toBe(1.08);
  // whatever the price, an order of the dollars shown buys at least the shares shown (in whole thousandths)
  [3.17, 9.99, 52.3, 97.4, 250, 733.33, 2500].forEach((price) => [0.001, 0.0137, 0.14, 1.2345, 12].forEach((gap) => {
    const a = adjustedDrip({ shares: Math.ceil(gap * 1000 - 1e-9) / 1000, usd: 0 }, price);
    expect(a.usd).toBeGreaterThanOrEqual(1);
    expect(Math.floor((a.usd / price) * 1000 + 1e-6) / 1000).toBeGreaterThanOrEqual(a.shares);
  }));
  // a buy already worth a dollar, nothing to buy and a minus stay as they are
  expect(adjustedDrip({ shares: 0.14, usd: 7.28 }, 52.3)).toEqual({ shares: 0.14, usd: 7.33 }); // 0.14 x 52.30 = 7.322, up to a cent
  expect(adjustedDrip({ shares: 0, usd: 0 }, 52.3)).toEqual({ shares: 0, usd: 0 });
  expect(adjustedDrip({ shares: -0.76, usd: -39.75 }, 52.3)).toEqual({ shares: -0.76, usd: -39.75 });
  // a share above $1,000: the smallest piece is already worth more than a dollar
  expect(adjustedDrip({ shares: 0.001, usd: 2.5 }, 2500)).toEqual({ shares: 0.001, usd: 2.5 });
  // exactly a dollar's worth is not raised; no price, nothing to work out
  expect(adjustedDrip({ shares: 0.004, usd: 1 }, 250)).toEqual({ shares: 0.004, usd: 1 });
  expect(adjustedDrip({ shares: 0.003, usd: 0.75 }, 250)).toEqual({ shares: 0.004, usd: 1 });
  expect(adjustedDrip({ shares: 0.01, usd: 0.5 }, undefined)).toEqual({ shares: 0.01, usd: 0.5 });
});
