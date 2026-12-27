/// <reference lib="esnext" />
// The dividend history of every ticker held or with a dividend in the transactions (shared/dividend-history.ts has the
// rules). READ ONLY: one GET for the request token of Fidelity's research pages and one read POST a symbol, both
// allowlisted in history-sync.ts. The token lives in this run's memory only: never stored, logged or part of an error.
// One request at a time, at most DIVIDEND_POSTS_PER_RUN symbols a run; each symbol once a week and never twice on one
// day. No token, a 403 or several failures in a row end the run and the day, the other jobs go on
import {
  DIVIDEND_GAP_MS, DIVIDEND_HISTORY_URL, DIVIDEND_POSTS_PER_RUN, DIVIDEND_TOKEN_URL, dividendsToRead, mergeDividends, parseDividendHistory, parseToken,
  type DividendStore, type DividendSymbol,
} from '../shared/dividend-history';
import type { Finding } from '../shared/contract';
import { nyDay } from '../shared/dates';
import type { Post } from './history-sync';

const FAILS_MAX = 3;
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 200);

export interface DividendDeps { get: (url: string) => Promise<unknown>; post: Post; wait: (ms: number) => Promise<void> }
/** store: after this run; read: symbols answered now; left: symbols for the next run (0 when the day is given up) */
export interface DividendRun { store: DividendStore; read: number; left: number; problems: Finding[] }

export async function readDividendHistory(prev: DividendStore | null, wanted: readonly DividendSymbol[], deps: DividendDeps, now: Date): Promise<DividendRun> {
  const today = nyDay(now);
  const asks = dividendsToRead(prev, wanted, today);
  const store: DividendStore = { version: 1, at: now.toISOString(), symbols: { ...prev?.symbols }, read: { ...prev?.read }, tried: { ...prev?.tried } };
  const problems: Finding[] = [];
  const problem = (f: Finding): void => { if (!problems.some((p) => p.id === f.id)) problems.push(f); };
  let read = 0;
  let token: string | null = null;
  try {
    token = parseToken(await deps.get(DIVIDEND_TOKEN_URL));
    if (!token) problem({ id: 'dividend-history-token', level: 'error', problem: 'no csrfToken in the tokens answer' });
  } catch (err) {
    problem({ id: 'dividend-history-token', level: 'error', problem: message(err) });
  }
  if (!token) return { store: { ...store, stopped: today }, read, left: 0, problems };

  const batch = asks.slice(0, DIVIDEND_POSTS_PER_RUN);
  let failed = 0; // in a row
  for (const symbol of batch) {
    await deps.wait(DIVIDEND_GAP_MS);
    store.tried[symbol] = today;
    let refused = false;
    try {
      const parsed = parseDividendHistory(await deps.post(DIVIDEND_HISTORY_URL, { symbol }, { 'x-csrf-token': token }), symbol);
      parsed.problems.forEach(problem);
      if (parsed.rows) {
        const rows = mergeDividends(store.symbols[symbol], parsed.rows);
        if (rows.length) store.symbols[symbol] = rows;
        store.read[symbol] = today;
        read += 1;
        failed = 0;
        continue;
      }
    } catch (err) {
      const text = message(err);
      refused = / 403$/.test(text);
      problem({ id: 'dividend-history-shape', level: 'error', problem: text });
    }
    failed += 1;
    if (refused || failed >= FAILS_MAX) return { store: { ...store, stopped: today }, read, left: 0, problems };
  }
  return { store, read, left: asks.length - batch.length, problems };
}
