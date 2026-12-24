/// <reference lib="esnext" />
// The positions closed in a tax year and their lots (plan closed-positions, shared/realized.ts has the rules). READ ONLY:
// the two POSTs the Positions page itself sends in its Closed positions view, closedpositions (one per tax year, every
// account of the login) and closedlots (one per page of the lots of one position), both allowlisted in history-sync.ts
// with the page's request token as their only added header. The context (pico, externalCustId, the token) comes from
// the page's own requests (inject.ts contextWatcher) and lives in the tab's memory only: it is never stored, logged or
// shown. Lots are asked only for positions whose numbers changed since their lots were last asked for, at most
// LOT_POSTS_PER_RUN requests a run; the rest waits for the next run
import {
  CLOSED_LOTS_URL, CLOSED_POSITIONS_URL, LOT_GAP_MS, LOT_POSTS_PER_RUN, LOTS_PAGES_MAX, closedLotsRequest, closedPositionsRequest, contextHeaders,
  lotsMatch, lotsToRead, mergeRealized, parseClosedLots, parseClosedPositions, realizedYearsToRead, withLots, type PageContext, type RealizedLot, type RealizedStore,
} from '../shared/realized';
import type { Finding } from '../shared/contract';
import type { Post } from './history-sync';

// a request that fails skips its position; this many positions failing in a row end the lots of the run (signed out, no network)
const LOT_FAILS_MAX = 3;

export interface RealizedDeps { postJson: Post; postText: (url: string, body: unknown, headers?: Record<string, string>) => Promise<string>; wait: (ms: number) => Promise<void> }
/** what a run did: the store after it, the years asked, the positions of those years, the positions whose lots were read now and those left for the next run */
export interface RealizedRun { store: RealizedStore; years: number[]; positions: number; lotsRead: number; lotsLeft: number; problems: Finding[] }

export async function readRealized(prev: RealizedStore | null, mine: readonly string[], ctx: PageContext, today: string, at: string, deps: RealizedDeps): Promise<RealizedRun> {
  const problems: Finding[] = [];
  const years = realizedYearsToRead(today, Object.keys(prev?.years ?? {}));
  let store: RealizedStore = prev ?? { version: 1, at, years: {} };
  let positions = 0;
  // 1. the closed positions of each year; a failed request throws (the job failed), a broken answer keeps the year as it was
  for (let i = 0; i < years.length; i++) {
    const year = years[i]!;
    const raw = await deps.postJson(CLOSED_POSITIONS_URL, closedPositionsRequest(mine, year, ctx), contextHeaders(ctx));
    const parsed = parseClosedPositions(raw, mine);
    parsed.problems.forEach((p) => problems.push(p));
    if (parsed.problems.some((p) => p.level === 'error')) continue;
    store = mergeRealized(store, String(year), parsed.accounts, at);
    Object.keys(parsed.accounts).forEach((a) => { positions += parsed.accounts[a]!.positions.length; });
  }

  // 2. the lots of the positions whose numbers changed: the current year first, then the previous one when stored
  const current = Number(today.slice(0, 4));
  const lotYears = [String(current)].concat(store.years[String(current - 1)] ? [String(current - 1)] : []);
  let posts = 0;
  let lotsRead = 0;
  let stopped = false;
  let failed = 0; // positions in a row whose request failed
  for (let y = 0; y < lotYears.length && !stopped; y++) {
    const year = lotYears[y]!;
    const asks = lotsToRead(store, year, mine);
    for (let k = 0; k < asks.length && !stopped; k++) {
      const { account, cusip } = asks[k]!;
      const lots: RealizedLot[] = [];
      let refused = false;
      let complete = false;
      try {
        for (let page = 1; ; page++) {
          if (posts >= LOT_POSTS_PER_RUN) { stopped = true; break; }
          posts += 1;
          const html = await deps.postText(CLOSED_LOTS_URL, closedLotsRequest(account, cusip, Number(year), today, page, ctx), contextHeaders(ctx));
          failed = 0;
          await deps.wait(LOT_GAP_MS);
          const parsed = parseClosedLots(html);
          parsed.problems.forEach((p) => problems.push(p));
          if (parsed.problems.some((p) => p.level === 'error')) { refused = true; break; }
          parsed.lots.forEach((l) => lots.push(l));
          // a one-page answer names itself as next and last page (step 0)
          const more = parsed.nextPage !== null && parsed.nextPage > page && (parsed.lastPage === null || page < parsed.lastPage);
          if (!more) { complete = true; break; }
          if (page >= LOTS_PAGES_MAX) {
            problems.push({ id: 'closed-lots-shape', level: 'warning', problem: `a closed position has more than ${LOTS_PAGES_MAX} pages of lots` });
            refused = true;
            break;
          }
        }
      } catch {
        // this position is asked again next time, the ones after it are still read: one that always fails blocks nobody
        failed += 1;
        if (failed >= LOT_FAILS_MAX) stopped = true;
        else await deps.wait(LOT_GAP_MS);
        continue;
      }
      if (refused) {
        // asked and refused: not asked again until the position's numbers change
        store = withLots(store, year, account, cusip, []);
      } else if (complete) {
        store = withLots(store, year, account, cusip, lots);
        lotsRead += 1;
        const p = store.years[year]![account]!.positions.find((x) => x.cusip === cusip)!;
        if (!lotsMatch(p, lots)) problems.push({ id: 'closed-lots-sum', level: 'warning', problem: 'the lots of a closed position do not add up to its cost, proceeds or gains' });
      }
    }
  }
  const lotsLeft = lotYears.reduce((n, year) => n + lotsToRead(store, year, mine).length, 0);
  return { store, years, positions, lotsRead, lotsLeft, problems };
}
