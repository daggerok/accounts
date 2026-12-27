/// <reference lib="esnext" />
// The daily closes of every ticker of the transactions, once a day (plan personal-perf-columns PR 2, owner answer Q4 a;
// shared/closes.ts has the rules). READ ONLY: the same GET of the quote pages' price chart the ranges use
// (`closesRequest` is `rangesRequest`, shared/chart.ts `chartAllowed`), 5 symbols a request, through GM_xmlhttpRequest
// with the owner's session; no new address, no new @connect. A symbol is read in full once, from 10 days before its first row
// (a held one from at least 300 days back, shared/closes.ts), then topped up from its last stored close; a top-up that finds the overlap changed (a split adjusted the closes)
// reads that symbol in full again in the same run. A batch that fails keeps what is stored
import { chartUrl, parseChart, parseJsonp } from '../shared/chart';
import { CLOSES_SLACK_DAYS, adjusted, closesPlan, coveredSince, mergeCloses, packCloses, type ClosesStore, type SymbolCloses, type Tracked } from '../shared/closes';
import type { Finding } from '../shared/contract';
import { addDays, nyDay } from '../shared/dates';
import { RANGES_BATCH, rangesRequest, type RangesRequest } from './ranges-sync';
import { olderThan } from './schedule';

const CLOSES_READ_GAP_MS = 24 * 60 * 60_000; // once a day, by the time since the last run

/** the allowlisted price history GET, the one the ranges send (nothing else may leave from here) */
export const closesRequest = rangesRequest;

/**
 * due when there is something to ask (closesPlan) and the last run is 24 hours old, there was none, or a tracked symbol
 * is neither stored nor asked yet (a ticker bought since the last run)
 */
export function closesDue(store: ClosesStore | null, tracked: readonly Tracked[], now: Date): boolean {
  const plan = closesPlan(store, tracked, nyDay(now));
  if (!plan.full.length && !plan.topUp.length) return false;
  return !store || olderThan(store.at, now, CLOSES_READ_GAP_MS) || tracked.some((t) => !store.symbols[t.symbol] && !store.asked[t.symbol]);
}

const chunks = <T>(xs: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 200);
// a day as the local midnight chartUrl formats
const localDate = (iso: string): Date => { const [y, m, d] = iso.split('-').map(Number) as [number, number, number]; return new Date(y, m - 1, d); };
const earliest = (days: readonly string[]): string => days.reduce((m, d) => (d < m ? d : m));

// store: the closes after this run; found: tracked symbols with closes; asked: symbols asked in this run; today: symbols
// that got bars in this run
export interface ClosesRun { store: ClosesStore; found: number; asked: number; today: number; problems: Finding[] }

/** the run: top-ups first (a changed overlap joins the full reads), then the full reads, 5 symbols a request */
export async function readCloses(store: ClosesStore | null, tracked: readonly Tracked[], request: RangesRequest, now: Date): Promise<ClosesRun> {
  const today = nyDay(now);
  const plan = closesPlan(store, tracked, today);
  const symbols: Record<string, SymbolCloses> = { ...(store?.symbols ?? {}) };
  const asked: Record<string, string> = { ...(store?.asked ?? {}) };
  const problems: Finding[] = [];
  const got = new Set<string>();
  const ask = async (batch: Tracked[], from: string, take: (t: Tracked, fresh: SymbolCloses) => void) => {
    try {
      const series = parseChart(parseJsonp(await request(chartUrl(batch.map((t) => t.symbol), localDate(from), now, 'DAILY'))));
      batch.forEach((t) => {
        const fresh = packCloses(series[t.symbol]?.bars ?? []);
        if (!fresh) { asked[t.symbol] = today; return; }
        take(t, fresh);
      });
    } catch (err) {
      if (!problems.length) problems.push({ id: 'closes.chart', level: 'error', problem: message(err) });
    }
  };
  const again: Tracked[] = [];
  for (const batch of chunks(plan.topUp, RANGES_BATCH)) {
    await ask(batch, addDays(earliest(batch.map((t) => symbols[t.symbol]!.asOf)), -CLOSES_SLACK_DAYS), (t, fresh) => {
      if (adjusted(symbols[t.symbol], fresh)) { again.push(t); return; }
      symbols[t.symbol] = mergeCloses(symbols[t.symbol], fresh);
      delete asked[t.symbol];
      got.add(t.symbol);
    });
  }
  for (const batch of chunks(plan.full.concat(again), RANGES_BATCH)) {
    await ask(batch, earliest(batch.map((t) => t.from)), (t, fresh) => {
      symbols[t.symbol] = coveredSince(fresh, t.from);
      delete asked[t.symbol];
      got.add(t.symbol);
    });
  }
  return {
    store: { version: 1, at: now.toISOString(), symbols, asked },
    found: tracked.filter((t) => !!symbols[t.symbol]).length,
    asked: plan.full.length + plan.topUp.length,
    today: got.size,
    problems,
  };
}
