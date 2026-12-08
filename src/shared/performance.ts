/// <reference lib="esnext" />
// Fidelity's own investment results (owner 2026-11-30: "go ahead with fidelity performance P&L", after our estimate from
// the transactions history came out a few thousand dollars high): the money flows of the Performance page's Balance
// change card, read with the page's session (a read: the request Fidelity's own page makes). Per account and standard
// period: the balances at both ends, deposits, withdrawals, dividends, interest, fees, the market change and the gain or
// loss. The viewer sums the shown accounts (dollars add up) and takes its P&L lines and Total return from here
import type { Account } from './model';

export const PERF_FLOW_URL = '/ftgw/digital/performance-api/account/v1/flow';
/** Fidelity's standard periods, as its page asks for them */
export const PERF_PERIODS = ['1M', '3M', 'YTD', '1Y', '3Y', '5Y', '10Y', 'LIFE'] as const;
export type PerfPeriod = (typeof PERF_PERIODS)[number];

/** one account's money over one period */
export interface PerfFlow {
  start: string; // ISO day
  end: string;
  begin: number; // balance at the start
  endBalance: number;
  deposits: number;
  withdrawals: number; // a positive number of dollars taken out
  dividends: number;
  interest: number;
  fees: number;
  market: number; // the market change
  gain: number; // Fidelity's gain or loss: the end less the start less the net money moved in
}
/** account number -> period -> flow; `asOf`: Fidelity's date of the numbers */
export interface Performance { asOf: string; accounts: Record<string, Partial<Record<PerfPeriod, PerfFlow>>> }

/** the request of the Balance change card for some accounts, per account (the viewer sums what it shows) */
export function perfRequest(accounts: ReadonlyArray<Pick<Account, 'number'>>): unknown {
  return {
    entityDetails: accounts.map((a) => ({ entityType: 'account', entityId: a.number, sourceSystemId: 'ICS' })),
    isAggregate: false,
    isSingleAccountRequired: true,
    includeDailyBalanceHistory: false,
    includeBalanceActivity: false,
    flowDetails: { standardTimePeriods: PERF_PERIODS.slice(), flowFrequency: ['MONTHLY'] },
    custInceptDtOpt: null,
  };
}

const iso = (us: unknown): string => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(us ?? ''));
  return m ? `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}` : '';
};
const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** the answer of the flow request: each account's summary per period (the monthly one, the others repeat it) */
export function parsePerf(json: unknown): Performance {
  const out: Performance = { asOf: '', accounts: {} };
  const ents = (json as { entityFlowDetails?: unknown } | null)?.entityFlowDetails;
  if (!Array.isArray(ents)) return out;
  ents.forEach((e: { entityId?: unknown; entityType?: unknown; asOfDate?: unknown; flowSummaryDetails?: unknown }) => {
    if (String(e?.entityType).toUpperCase() !== 'ACCOUNT' || typeof e.entityId !== 'string' || !Array.isArray(e.flowSummaryDetails)) return;
    const asOf = iso(e.asOfDate);
    if (asOf > out.asOf) out.asOf = asOf;
    const mine: Partial<Record<PerfPeriod, PerfFlow>> = {};
    e.flowSummaryDetails.forEach((f: { timePeriodLable?: unknown; flowSummary?: Record<string, unknown> }) => {
      const p = String(f?.timePeriodLable) as PerfPeriod;
      const s = f?.flowSummary;
      if (!(PERF_PERIODS as readonly string[]).includes(p) || !s || mine[p]) return;
      mine[p] = {
        start: iso(s.startDate), end: iso(s.endDate), begin: n(s.beginBalance), endBalance: n(s.endBalance),
        deposits: n(s.deposits), withdrawals: Math.abs(n(s.withdrawals)), dividends: n(s.dividends), interest: n(s.interest),
        fees: n(s.fees), market: n(s.marketChange), gain: n(s.gainLoss),
      };
    });
    out.accounts[e.entityId] = mine;
  });
  return out;
}

/** the shown accounts together over a period: dollars summed; null when any of them lacks it */
export function perfOf(perf: Performance | undefined, accounts: readonly string[], period: PerfPeriod): PerfFlow | null {
  if (!perf || !accounts.length) return null;
  const flows = accounts.map((a) => perf.accounts[a]?.[period]);
  if (flows.some((f) => !f)) return null;
  const all = flows as PerfFlow[];
  const sum = (k: keyof PerfFlow) => all.reduce((s, f) => s + (f[k] as number), 0);
  const start = all.reduce((m, f) => (!m || (f.start && f.start < m) ? f.start : m), '');
  const end = all.reduce((m, f) => (f.end > m ? f.end : m), '');
  return { start, end, begin: sum('begin'), endBalance: sum('endBalance'), deposits: sum('deposits'), withdrawals: sum('withdrawals'), dividends: sum('dividends'), interest: sum('interest'), fees: sum('fees'), market: sum('market'), gain: sum('gain') };
}

/**
 * a P&L of the flows: the gain, its percent over the start plus the money put in (the simple way Fidelity's Balance change
 * reads); kept simple on purpose, the flows carry no dates to weigh (architect review FIN2), the viewer's hint says so
 */
export function perfChange(f: PerfFlow | null): { change: number; pct: number | null } | null {
  if (!f) return null;
  const base = f.begin + Math.max(0, f.deposits - f.withdrawals);
  return { change: Math.round(f.gain * 100) / 100, pct: base > 0 ? (f.gain / base) * 100 : null };
}

/** a stored copy, checked; anything else is undefined */
export function cleanPerf(v: unknown): Performance | undefined {
  const p = v as Performance | null;
  if (!p || typeof p !== 'object' || typeof p.asOf !== 'string' || !p.accounts || typeof p.accounts !== 'object') return undefined;
  return p;
}

/** read once a day, like the betas: never read yet, or last read on another day */
export const perfDue = (ds: { performanceAt?: string; accounts: unknown[] } | null, now: Date): boolean =>
  !!ds && ds.accounts.length > 0 && (!ds.performanceAt || new Date(ds.performanceAt).toDateString() !== now.toDateString());

/** the rows of the sheet's fidelity_performance tab: one per account and period */
export interface PerfRow extends PerfFlow { account: string; period: PerfPeriod; asOf: string }
export const perfRows = (p: Performance): PerfRow[] => Object.keys(p.accounts).sort().flatMap((account) =>
  PERF_PERIODS.filter((period) => p.accounts[account]![period]).map((period) => ({ account, period, asOf: p.asOf, ...p.accounts[account]![period]! })));
export function perfFromRows(rows: PerfRow[]): Performance | undefined {
  const out: Performance = { asOf: '', accounts: {} };
  rows.forEach(({ account, period, asOf, ...f }) => {
    if (!account || !(PERF_PERIODS as readonly string[]).includes(period)) return;
    if (asOf > out.asOf) out.asOf = asOf;
    (out.accounts[account] = out.accounts[account] ?? {})[period] = { start: f.start ?? '', end: f.end ?? '', begin: f.begin ?? 0, endBalance: f.endBalance ?? 0, deposits: f.deposits ?? 0, withdrawals: f.withdrawals ?? 0, dividends: f.dividends ?? 0, interest: f.interest ?? 0, fees: f.fees ?? 0, market: f.market ?? 0, gain: f.gain ?? 0 };
  });
  return Object.keys(out.accounts).length ? out : undefined;
}
