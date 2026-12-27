/// <reference lib="esnext" />
// Writing the fidelity_* tabs from the Fidelity tab, the only writer of the sheet (one way data flow, shared/sheets/
// sync.ts): the viewer hands over its Google token and the spreadsheet id through Tampermonkey storage after ☁️ and on
// every silent renew; requests to sheets.googleapis.com go through GM_xmlhttpRequest (page CSP and CORS do not apply)
import { SheetsClient, chunkPrintsOf, statusOf, type ChunkPrint, type FetchLike, type TrimResult } from '../shared/sheets/client';
import { SET_TABS, fingerprint, markUpdated, readTab, pushAdp, pushBetas, pushCloses, pushDividendHistory, pushPerformance, pushRanges, pushPositions, pushRealized, pushSummary, pushTaxSummary, pushTransactions, pushWorkforce, type DataSet, type SetData } from '../shared/sheets/sync';
import { ADP_DAILY, TRANSACTIONS, UPDATES } from '../shared/sheets/tabs';
import type { AdpBalance } from '../shared/adp/mykplan';
import { readStores, seedStores, setsToSeed } from '../shared/sheets/seed';
import { parseRejected, withRejected } from '../shared/sheets/rejected';
import { gmGet, gmSet } from './gm';

export const GOOGLE_KEY = 'accounts.google'; // JSON { token, expiresAt, spreadsheetId }
export interface GoogleHandoff { token: string; expiresAt: number; spreadsheetId: string }
// the handed-over tokens Google Sheets rejected (shared/sheets/rejected.ts): JSON of their expiry times, never a token
export const REJECTED_KEY = 'accounts.googleRejected';

type GmRequest = (d: {
  method: string; url: string; headers?: Record<string, string>; data?: string; responseType?: 'text';
  onload: (r: { status: number; responseText: string; responseHeaders: string }) => void;
  onerror: (e: unknown) => void; ontimeout?: () => void; timeout?: number;
}) => void;

// a fetch over GM_xmlhttpRequest returning a real Response, so the shared Sheets client works unchanged
export function gmFetch(request: GmRequest): FetchLike {
  return (input, init) => new Promise<Response>((resolve, reject) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => { headers[k] = v; });
    request({
      method: init?.method ?? 'GET', url: input, headers, data: typeof init?.body === 'string' ? init.body : undefined, responseType: 'text', timeout: 30000,
      onload: (r) => {
        const h = new Headers();
        r.responseHeaders.split(/\r?\n/).forEach((line) => { const i = line.indexOf(':'); if (i > 0) h.append(line.slice(0, i).trim(), line.slice(i + 1).trim()); });
        resolve(new Response(r.status === 204 ? null : r.responseText, { status: r.status || 200, headers: h }));
      },
      onerror: () => reject(new Error(`network error: ${input}`)),
      ontimeout: () => reject(new Error(`timeout: ${input}`)),
    });
  });
}

// a token is used only with a minute left and while Sheets did not reject it (`rejected`: the marks); otherwise the data
// waits for the viewer (☁️ or its silent renew)
export function usableHandoff(raw: unknown, now: number, rejected: readonly number[] = []): GoogleHandoff | null {
  if (typeof raw !== 'string') return null;
  try {
    const g = JSON.parse(raw) as GoogleHandoff;
    return g.token && g.spreadsheetId && g.expiresAt - now > 60_000 && rejected.indexOf(g.expiresAt) < 0 ? g : null;
  } catch {
    return null;
  }
}

// the spreadsheet id of the last handoff whether its token is still usable or not (pin.ts asks about it either way)
export function handoffSheet(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  try {
    const id = (JSON.parse(raw) as Partial<GoogleHandoff>).spreadsheetId;
    return typeof id === 'string' ? id : '';
  } catch {
    return '';
  }
}

/**
 * Whether a handoff of a viewer tab replaces the kept one: not when its token was rejected already while the kept one still
 * works for the same spreadsheet (a second viewer tab hands over its older token when it loads)
 */
export const takesHandoff = (kept: unknown, given: string, now: number, rejected: readonly number[]): boolean => {
  const good = usableHandoff(kept, now, rejected);
  return !good || !!usableHandoff(given, now, rejected) || !usableHandoff(given, now) || handoffSheet(given) !== good.spreadsheetId;
};

/** the marks of the rejected tokens kept now */
export const rejectedNow = (): number[] => parseRejected(gmGet<unknown>(REJECTED_KEY, null)) ?? [];
/** the handed-over sign-in the script may write with now, null when there is none */
export const storedHandoff = (): GoogleHandoff | null => usableHandoff(gmGet<unknown>(GOOGLE_KEY, null), Date.now(), rejectedNow());
const REJECTED = 'Google did not accept the sign-in: click anywhere in the viewer, it renews it';
/** the panel's words while no sign-in is usable: `rejected` the kept token still has time left but Sheets refused it */
export function handoffWait(raw: unknown, now: number, rejected: readonly number[]): { rejected: boolean; note: string } {
  const refused = !!usableHandoff(raw, now) && !usableHandoff(raw, now, rejected);
  return { rejected: refused, note: refused ? `sheets: ${REJECTED}` : 'sheets: waiting for ☁️ in the viewer (it hands over the Google sign-in)' };
}
export const handoffWaitNow = (): ReturnType<typeof handoffWait> => handoffWait(gmGet<unknown>(GOOGLE_KEY, null), Date.now(), rejectedNow());

/** Sheets answered 401 to the handed-over token; `first`: this write is the first one that saw it, so it alone is told */
export class TokenRejected extends Error {
  readonly first: boolean;
  /** how long the token should still have worked by its own clock */
  readonly minutesLeft: number;
  constructor(first: boolean, minutesLeft: number) {
    super(REJECTED);
    this.name = 'TokenRejected';
    this.first = first;
    this.minutesLeft = minutesLeft;
  }
}
/**
 * Whether a failed write gets a notice. One rejected token fails the writes of every open tab: it is told once, by the
 * first. Any other failure is told unless the write was a `quiet` one (the kept copy offered again), which only the panel says
 */
export const tellsFailure = (err: unknown, quiet: boolean): boolean => (err instanceof TokenRejected ? err.first : !quiet);

// what became of the empty columns of each tab in this script session, per spreadsheet (client.ts trimColumns): each tab is
// looked at once a page load, so a tab the owner keeps notes in is read once, never on every write
const trims = new Map<string, Map<string, TrimResult>>();
const trimsOf = (id: string): Map<string, TrimResult> => {
  let m = trims.get(id);
  if (!m) { m = new Map(); trims.set(id, m); }
  return m;
};
/** tests start each case with no memory of earlier trims */
export const forgetTrims = (): void => { trims.clear(); };

/**
 * The panel's words about the columns right of the headers in this spreadsheet: the tabs where a cell there holds something
 * (kept, the owner's notes are never deleted) and the ones whose trim failed; '' when there is nothing to say
 */
export function trimNote(spreadsheetId: string): string {
  const m = trims.get(spreadsheetId);
  if (!m) return '';
  const of = (r: TrimResult) => Array.from(m.entries()).filter(([, v]) => v === r).map(([k]) => k);
  const notes = of('notes');
  const failed = of('failed');
  return (notes.length ? `; empty columns not trimmed in ${notes.join(', ')}: a cell right of the header holds something` : '')
    + (failed.length ? `; trimming the empty columns failed in ${failed.join(', ')}` : '');
}

/**
 * A client of the handed-over spreadsheet. It cannot renew a token: one that Sheets rejects (`force`) is marked for the
 * viewer, and the write goes on only when the viewer handed over another one for this spreadsheet meanwhile; else it fails
 * with TokenRejected and the data waits
 */
const clientOf = (g: GoogleHandoff, fetcher: FetchLike): SheetsClient => {
  let now = g;
  return new SheetsClient({
    fetch: fetcher,
    spreadsheetId: g.spreadsheetId,
    trim: trimsOf(g.spreadsheetId),
    getToken: async (force) => {
      if (!force) return now.token;
      const { marks, first } = withRejected(rejectedNow(), now.expiresAt, Date.now());
      if (first) gmSet(REJECTED_KEY, JSON.stringify(marks));
      const next = storedHandoff();
      if (!next || next.spreadsheetId !== g.spreadsheetId || next.expiresAt === now.expiresAt) throw new TokenRejected(first, Math.max(0, Math.round((now.expiresAt - Date.now()) / 60_000)));
      now = next;
      return now.token;
    },
  });
};

/**
 * The rows of adp_mykplan_balances_daily as the sheet holds them (a missing tab reads as empty): a mykplan tab whose
 * store lost its daily rows reads them back once before it writes or asks mykplan (shared/adp/mykplan.ts seedDays)
 */
export const readAdpDaily = (g: GoogleHandoff, fetcher: FetchLike): Promise<AdpBalance[]> => readTab(clientOf(g, fetcher), ADP_DAILY);

type Prints = Partial<Record<DataSet, string>>;

/**
 * Before the first write of a set to this spreadsheet (no print of it in `kept`) the script's stores take back what only
 * the sheet still has (shared/sheets/seed.ts). `stores.get` is asked again after the read, so a copy stored meanwhile is
 * not lost, and the filled stores are kept before anything is written. A failed read throws: the caller writes nothing
 */
export async function fillStores(sets: readonly DataSet[], kept: KeptPrints | null, g: GoogleHandoff, fetcher: FetchLike, stores: { get: () => SetData; set: (d: SetData) => void }): Promise<void> {
  const missing = setsToSeed(sets, kept && kept.id === g.spreadsheetId ? kept.prints ?? {} : {});
  if (!missing.length) return;
  const old = await readStores(clientOf(g, fetcher), missing);
  stores.set(seedStores(stores.get(), old));
}
/** the chunk prints of a tab written in parts, by tab name (only fidelity_transactions has them) */
type TabChunks = Partial<Record<string, ChunkPrint[]>>;

/**
 * Whether the sets after a failed one would fail the same way: a rejected sign-in, or Google and the network still not
 * answering after the client's own retries (no status, 429, 5xx). Any other answer of Sheets is about that one tab
 */
const stopsRun = (err: unknown): boolean => { const status = statusOf(err); return err instanceof TokenRejected || status === 0 || status === 429 || status >= 500; };

/**
 * Write the given sets (summary, positions, transactions, betas, ranges, ...) from the script's copies, skipping a set with nothing in it
 * or with the same content as its last write (`prints`), then mark the written ones in fidelity_updates. Returns the
 * sets written and the prints to keep. `chunks`: the parts of fidelity_transactions as last written to this spreadsheet
 * (sync.ts pushTransactions); `starting` is called right before a set is written, so the caller can drop what it keeps
 * about that set first: a write cut short (an error, the page left) must not leave prints that claim the new content.
 * `laidOut`: fidelity_updates of this spreadsheet is in DATA_SETS order already (sync.ts markUpdated); `laidOut` comes back
 * true once a mark went in, so the caller keeps it for the next run. A set whose tab cannot be written (a protected
 * range, a header of another version) does not hold up the others: the rest is written and marked, and the first error
 * comes back as `failed` for the caller to throw once it kept the prints. An error every set would meet ends the run
 */
export async function writeSets(sets: readonly DataSet[], data: SetData, prints: Prints, g: GoogleHandoff, fetcher: FetchLike, log: (line: string) => void, more: { chunks?: TabChunks; starting?: (set: DataSet) => void; laidOut?: boolean; heartbeat?: (set: DataSet) => boolean } = {}): Promise<{ done: DataSet[]; prints: Prints; chunks: TabChunks; laidOut: boolean; checked: DataSet[]; at: string; failed: { err: unknown } | null }> {
  const client = clientOf(g, fetcher);
  const done: DataSet[] = [];
  const next: Prints = { ...prints };
  const chunks: TabChunks = { ...(more.chunks ?? {}) };
  // A set with the same content as its last write is skipped only while its tabs are still in the spreadsheet (owner
  // 2026-11-26: "why if I removed the data we wont do full reread?"): a tab deleted by hand comes back with the next
  // write. The tabs are listed once a run, and only when a set would be skipped
  let tabs: Set<string> | null = null;
  const tabsThere = async (set: DataSet): Promise<boolean> => {
    if (!tabs) tabs = new Set((await client.listTabs()).tabs.map((t) => t.title));
    return SET_TABS[set].every((name) => tabs!.has(name));
  };
  // the sets found unchanged whose heartbeat is due (review FT3): only their checked_at goes to fidelity_updates
  const beat: DataSet[] = [];
  let failed: { err: unknown } | null = null;
  for (const set of sets) {
    try {
      const print = fingerprint(set, data);
      if (!print) continue;
      if (print === prints[set] && (await tabsThere(set))) {
        if (more.heartbeat && more.heartbeat(set)) beat.push(set);
        continue;
      }
      if (more.starting) more.starting(set);
      if (set === 'summary') await pushSummary(client, data.ds!, log);
      if (set === 'positions') await pushPositions(client, data.ds!, log);
      if (set === 'transactions') chunks[TRANSACTIONS.name] = await pushTransactions(client, data.store!, log, chunkPrintsOf(chunks[TRANSACTIONS.name]));
      if (set === 'betas') await pushBetas(client, data.ds!, log);
      if (set === 'ranges') await pushRanges(client, data.ds!, log);
      if (set === 'performance') await pushPerformance(client, data.ds!, log);
      if (set === 'taxes') await pushTaxSummary(client, data.ds!, log);
      if (set === 'adp') await pushAdp(client, data.adp!, log);
      if (set === 'workforce') await pushWorkforce(client, data.workforce!, log);
      if (set === 'closes') await pushCloses(client, data.closes!, log);
      if (set === 'realized') await pushRealized(client, data.realized!, log);
      if (set === 'payouts') await pushDividendHistory(client, data.payouts!, log);
      next[set] = print;
      done.push(set);
    } catch (err) {
      failed = failed ?? { err };
      if (stopsRun(err)) break;
    }
    tabs = null; // the write may have added tabs
  }
  const at = new Date().toISOString();
  const checked = done.concat(beat);
  try {
    if (checked.length) await markUpdated(client, done, at, !!more.laidOut, { checked: beat });
  } catch (err) {
    // the marks usually fail for the reason the set did: that first error is the one to tell
    throw failed ? failed.err : err;
  }
  return { done, prints: next, chunks, laidOut: !!more.laidOut || checked.length > 0, checked, at, failed };
}

/**
 * the sets offered to the sheet after a read of the positions. A read that is a job (a sync of the viewer, the panel
 * button, the first read of a page, which is also how a round trip from another page arrives) offers every set: the
 * ones with nothing new are skipped by their print, and a tab deleted in the sheet is written again from the script's
 * own copy. The quiet reads of 👀 between them offer only what they read. Seen live 2026-11-27: the round trip was not
 * counted as a job, so the transactions tab was never offered
 */
export const setsAfterRead = (job: boolean): DataSet[] => (job ? ['summary', 'positions', 'transactions', 'betas', 'ranges', 'performance', 'taxes', 'closes', 'realized', 'payouts'] : ['summary', 'positions']);

/**
 * what the script keeps in Tampermonkey storage about its writes (common.ts PRINTS_KEY), for one spreadsheet; `laidOut`: its
 * fidelity_updates is in DATA_SETS order, in the columns named by `layout`
 */
// `checked`: when each set last got a checked_at in fidelity_updates (written or found unchanged), for the hourly heartbeat
export interface KeptPrints { id?: string; prints?: Prints; chunks?: TabChunks; laidOut?: boolean; layout?: string; checked?: Partial<Record<DataSet, string>> }

/**
 * the columns of fidelity_updates `laidOut` holds for: a flag kept under other columns (0.1.141 and older: rows and
 * script_version, removed 2026-12-09) is not trusted, so the next mark takes the slow way, whose ensureTab lays the tab
 * out again in these columns; the fast way never reads the header
 */
export const MARKS_LAYOUT = UPDATES.columns.join(',');
const laidOutNow = (k: KeptPrints): boolean => !!k.laidOut && k.layout === MARKS_LAYOUT;

/** a set found unchanged gets its checked_at at most this often (review FT3: about 6 small writes an hour less than every 10 min) */
export const HEARTBEAT_MS = 60 * 60_000;
/** whether a set's heartbeat is due: never checked, or checked at least HEARTBEAT_MS ago */
export const heartbeatDue = (last: string | undefined, now: number): boolean => !last || !(now - Date.parse(last) < HEARTBEAT_MS);

/**
 * What storage keeps after a run that wrote `done` to spreadsheet `id`: the record as storage holds it NOW (another tab,
 * mykplan or Workforce, may have stored its own sets meanwhile) with only these sets' prints, and the parts of
 * fidelity_transactions when that set was written, put in. Another spreadsheet in storage is replaced by this one, with
 * only what this run wrote. `laidOut` stays once either side knows it under this `layout` (review FT8: the whole object read at the start
 * and written at the end dropped the print another tab had stored in between, so that set was written again)
 */
export function mergeKept(now: KeptPrints | null, id: string, done: readonly DataSet[], own: { prints: Prints; chunks: TabChunks; laidOut: boolean; checked?: Partial<Record<DataSet, string>> }): KeptPrints {
  const base: KeptPrints = now && now.id === id ? now : { id };
  const laidOut = own.laidOut || laidOutNow(base);
  const prints: Prints = { ...(base.prints ?? {}) };
  const chunks: TabChunks = { ...(base.chunks ?? {}) };
  done.forEach((set) => { if (own.prints[set] !== undefined) prints[set] = own.prints[set]; });
  if (done.includes('transactions')) {
    const parts = own.chunks[TRANSACTIONS.name];
    if (parts) chunks[TRANSACTIONS.name] = parts; else delete chunks[TRANSACTIONS.name];
  }
  const checked = { ...(base.checked ?? {}), ...(own.checked ?? {}) };
  return { id, prints, chunks, laidOut, ...(laidOut ? { layout: MARKS_LAYOUT } : {}), ...(Object.keys(checked).length ? { checked } : {}) };
}

/**
 * writeSets with the prints kept in storage. They belong to one spreadsheet: a new one gets every set. Right before the
 * transactions go out, their print and parts are dropped from storage, so a write cut short (an error, the page left
 * on the way back) writes that tab whole next time and never trusts parts it may have changed. The new prints are
 * stored once the written sets are marked, also when another set failed: its error is thrown after that. Each store
 * reads storage again and changes only this run's sets (mergeKept). A set found unchanged gets its checked_at in fidelity_updates at most once an hour
 * (`checked` per set, review FT3), so the sheet tells a script that runs from one that stopped. `wrote` hears of the sets
 * written, before the error of another one is thrown. Returns the sets written
 */
export async function writeKept(sets: readonly DataSet[], data: SetData, g: GoogleHandoff, fetcher: FetchLike, storage: { get: () => KeptPrints | null; set: (k: KeptPrints) => void; wrote?: (sets: DataSet[]) => void }): Promise<DataSet[]> {
  const kept = storage.get() ?? {};
  const same = kept.id === g.spreadsheetId;
  const starting = (set: DataSet) => {
    if (set !== 'transactions') return;
    const now = storage.get();
    if (!now || now.id !== g.spreadsheetId) return;
    const prints: Prints = { ...(now.prints ?? {}) };
    delete prints.transactions;
    const chunks: TabChunks = { ...(now.chunks ?? {}) };
    delete chunks[TRANSACTIONS.name];
    storage.set({ ...now, prints, chunks });
  };
  // the heartbeat of a set found unchanged: at most once an hour per set, by what storage holds NOW (another tab may have just beaten it)
  const heartbeat = (set: DataSet): boolean => { const now = storage.get(); return heartbeatDue(now && now.id === g.spreadsheetId ? now.checked?.[set] : undefined, Date.now()); };
  const { done, prints, chunks, laidOut, checked, at, failed } = await writeSets(sets, data, same ? kept.prints ?? {} : {}, g, fetcher, () => {}, { chunks: same ? kept.chunks ?? {} : {}, starting, laidOut: same && laidOutNow(kept), heartbeat });
  storage.set(mergeKept(storage.get(), g.spreadsheetId, done, { prints, chunks, laidOut, checked: Object.fromEntries(checked.map((set) => [set, at])) }));
  if (done.length && storage.wrote) storage.wrote(done);
  if (failed) throw failed.err;
  return done;
}
