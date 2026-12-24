/// <reference lib="esnext" />
// Google Sheets API v4 over an injected fetch and token getter, so the viewer (window.fetch + GIS) and
// the userscript (GM_xmlhttpRequest + the token the viewer shared) run the same code. Rewritten after
// daggerok/twitter src/sheets.ts: writes are "overwrite rows 2..n+1 in one PUT, then clear the tail",
// so a failed PUT leaves the old rows in place; the clear ends at the grid row count (a range past the
// grid is a 400). A 401 asks the getter for a fresh token once and repeats the call once.
// One client is one run of writes (the userscript makes a new one per writeSets): the tab list is read once and kept,
// updated after a tab is added, frozen or grown by a write, so a run of 6 tabs no longer lists them 6 times (review
// 2026-11-25: 14 of 29 calls of a summary plus positions write were this overhead)
import { TAB_NAMES, columnLetter, type Cell, type TabSpec } from './tabs';

const API = 'https://sheets.googleapis.com/v4';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
// force = true: the last token got a 401, renew it even when it looks fresh
export type TokenGetter = (force: boolean) => Promise<string>;

interface SheetsClientOptions {
  fetch: FetchLike;
  getToken: TokenGetter;
  spreadsheetId: string;
  // the empty columns right of the header of our tabs are deleted, once per tab: this map is the memory of one script
  // session for this spreadsheet (trimColumns). Without it nothing is trimmed
  trim?: Map<string, TrimResult>;
}

/**
 * What became of the columns right of a tab's header in this script session: deleted, kept because a cell there holds
 * something (the owner's notes are never deleted), or the delete failed
 */
export type TrimResult = 'trimmed' | 'notes' | 'failed';

/** the pauses before the 2nd, 3rd and 4th try of a call that Google or the network failed */
const RETRY_PAUSES_MS = [1000, 4000, 10000];
const RETRY_STATUSES = [429, 500, 502, 503, 504];
const MAX_RETRY_AFTER_MS = 30000;
/** reads, writes of values and clears do the same thing twice; adding a tab or rows would be done twice, so those never repeat */
let pause = (ms: number): Promise<void> => new Promise<void>((r) => setTimeout(r, ms));
/** tests swap the timer (and get the real one back by calling it with no argument) */
export const setRetrySleep = (fn?: (ms: number) => Promise<void>): void => { pause = fn ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))); };
const repeatable = (method: string, path: string): boolean => method === 'GET' || method === 'PUT' || path.includes('/values:batchUpdate') || path.endsWith(':clear');

interface TabInfo {
  title: string;
  sheetId: number;
  rows: number;
  frozenRows: number;
  // the grid's column count (0 when Google did not say)
  cols: number;
}

export class SheetsError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsError';
    this.status = status;
  }
}

/** the sign-in works but was given without the Google Sheets scope: another sign-in helps, another spreadsheet does not */
export const NO_SHEETS_ACCESS = 'Google did not give access to Google Sheets: press ☁️ in the viewer and tick the Google Sheets box in the Google window';
export const lacksSheetsAccess = (e: unknown): boolean => e instanceof Error && e.message === NO_SHEETS_ACCESS;
/** Google's words of a 403 for a token without the scope, unlike the 403 of an account that may not open the spreadsheet */
const isScopeRefusal = (status: number, msg: string): boolean => status === 403 && /insufficient authentication scopes/i.test(msg);

export const statusOf = (e: unknown): number =>
  typeof e === 'object' && e !== null && typeof (e as { status?: unknown }).status === 'number' ? (e as { status: number }).status : 0;

/** Tab names here are fidelity_*, but any name is quoted the way A1 notation wants it. */
const quoteTab = (name: string): string => (/^[A-Za-z0-9_]+$/.test(name) ? name : "'" + name.replace(/'/g, "''") + "'");
/** characters of row JSON per PUT (the Sheets API wants requests well under 2 MB) */
export const CHUNK_CHARS = 900_000;
let chunkChars = CHUNK_CHARS;
/**
 * tests that need several parts swap the size for a small one (and get the real one back by calling it with no
 * argument): a few hundred short rows then make the parts that 18,000 rows make for real, without seconds of CPU that a
 * loaded machine turns into a timeout
 */
export const setChunkChars = (n?: number): void => { chunkChars = n ?? CHUNK_CHARS; };

const a1 = (tab: string, cells: string): string => quoteTab(tab) + '!' + cells;
const enc = (tab: string, cells: string): string => encodeURIComponent(a1(tab, cells));

type Meta = {
  properties?: { title?: string };
  sheets?: { properties?: SheetProps }[];
};
type SheetProps = { title?: string; sheetId?: number; gridProperties?: { rowCount?: number; frozenRowCount?: number; columnCount?: number } };

const toInfo = (p: SheetProps | undefined): TabInfo => ({
  title: (p && p.title) || '',
  sheetId: p && typeof p.sheetId === 'number' ? p.sheetId : -1,
  rows: (p && p.gridProperties && p.gridProperties.rowCount) || 0,
  frozenRows: (p && p.gridProperties && p.gridProperties.frozenRowCount) || 0,
  cols: (p && p.gridProperties && p.gridProperties.columnCount) || 0,
});

/**
 * One part of a big write (writeAll in parts under CHUNK_CHARS): its first row number, its row count and a print of
 * exactly the cells it sent. A caller that keeps the parts of its last successful write of a tab to this spreadsheet
 * hands them back, and the parts with the same print, first row and count are not sent again (fidelity_transactions:
 * rows are sorted by date, new ones land in the last part)
 */
export interface ChunkPrint { start: number; count: number; print: string }

/** stored chunk prints read back from storage: anything malformed reads as none (then everything is written) */
export function chunkPrintsOf(raw: unknown): ChunkPrint[] {
  if (!Array.isArray(raw)) return [];
  const ok = raw.every((c) => !!c && typeof c === 'object' && Number.isInteger((c as ChunkPrint).start) && Number.isInteger((c as ChunkPrint).count) && (c as ChunkPrint).count > 0 && typeof (c as ChunkPrint).print === 'string');
  return ok ? (raw as ChunkPrint[]).map((c) => ({ start: c.start, count: c.count, print: c.print })) : [];
}

// two independent 32-bit hashes and the length of the part's JSON: a changed part with the same print is out of reach
function printOf(json: string, count: number): string {
  let h1 = 5381;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    const c = json.charCodeAt(i);
    h1 = (Math.imul(h1, 33) ^ c) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193) >>> 0;
  }
  return `${count}:${json.length}:${h1.toString(36)}:${h2.toString(36)}`;
}

interface UpsertOptions<T> {
  // how a stored record and an incoming one with the same id combine (default: the incoming one wins)
  merge?: (stored: T, incoming: T) => T;
  // order of the written rows (default: stored order, new ids appended in their incoming order)
  sort?: (a: T, b: T) => number;
}

export class SheetsClient {
  private readonly opts: SheetsClientOptions;
  // the tab list of this run (null until the first listTabs)
  private tabsCache: TabInfo[] | null = null;

  constructor(opts: SheetsClientOptions) {
    this.opts = opts;
  }

  get spreadsheetId(): string {
    return this.opts.spreadsheetId;
  }

  /** One Sheets call; a 401 renews the token and repeats once. Errors carry the status and Google's message. */
  async call<T>(method: string, path: string, body?: unknown, what?: string): Promise<T> {
    let token = await this.opts.getToken(false);
    let res = await this.sendRetrying(method, path, token, body);
    if (res.status === 401) {
      token = await this.opts.getToken(true);
      res = await this.sendRetrying(method, path, token, body);
    }
    const textBody = await res.text();
    let json: unknown = null;
    try { json = textBody ? JSON.parse(textBody) : null; } catch { /* not json */ }
    if (!res.ok) {
      const err = json as { error?: { message?: string } } | null;
      const msg = (err && err.error && err.error.message) || textBody.slice(0, 200) || 'HTTP ' + res.status;
      if (isScopeRefusal(res.status, msg)) throw new SheetsError(NO_SHEETS_ACCESS, res.status);
      const hint = res.status === 401 ? ' (sign in to Google again)'
        : res.status === 403 ? ' (no access to this spreadsheet with this Google account)'
        : res.status === 404 ? ' (spreadsheet not found: check its URL)'
        : '';
      throw new SheetsError('Google Sheets ' + res.status + ' on ' + (what || method + ' ' + path.split('?')[0]) + ': ' + msg + hint, res.status);
    }
    return json as T;
  }

  /** send, and on 429, 5xx or a network error send again after 1 s, 4 s, 10 s (Retry-After when Google names a pause) */
  private async sendRetrying(method: string, path: string, token: string, body: unknown): Promise<Response> {
    const again = repeatable(method, path);
    for (let attempt = 0; ; attempt++) {
      const last = !again || attempt >= RETRY_PAUSES_MS.length;
      let res: Response;
      try {
        res = await this.send(method, path, token, body);
      } catch (err) {
        if (last) throw err;
        await pause(RETRY_PAUSES_MS[attempt]!);
        continue;
      }
      if (last || RETRY_STATUSES.indexOf(res.status) < 0) return res;
      const header = res.headers && res.headers.get ? res.headers.get('Retry-After') : null;
      const named = header ? Number(header) : NaN;
      await pause(Number.isFinite(named) && named >= 0 ? Math.min(named * 1000, MAX_RETRY_AFTER_MS) : RETRY_PAUSES_MS[attempt]!);
    }
  }

  private send(method: string, path: string, token: string, body: unknown): Promise<Response> {
    const headers: Record<string, string> = { Authorization: 'Bearer ' + token };
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return this.opts.fetch(API + path, init);
  }

  private get base(): string {
    const id = this.opts.spreadsheetId.trim();
    if (!id) throw new SheetsError('No spreadsheet: attach one in Setup first', 0);
    return '/spreadsheets/' + encodeURIComponent(id);
  }

  /** The spreadsheet title and its tabs (Attach checks access with it). */
  async listTabs(): Promise<{ title: string; tabs: TabInfo[] }> {
    const m = await this.call<Meta>('GET', this.base + '?fields=properties.title,sheets.properties(title,sheetId,gridProperties(rowCount,frozenRowCount,columnCount))', undefined, 'list tabs');
    const tabs = (m && m.sheets ? m.sheets : []).map((s) => toInfo(s.properties)).filter((t) => !!t.title);
    this.tabsCache = tabs.slice();
    return { title: (m && m.properties && m.properties.title) || '', tabs };
  }

  // the tabs as this run knows them: listed once, then kept up to date by remember()
  private async knownTabs(): Promise<TabInfo[]> {
    return this.tabsCache ?? (await this.listTabs()).tabs;
  }

  private remember(tab: TabInfo): void {
    if (!this.tabsCache) return;
    this.tabsCache = this.tabsCache.filter((t) => t.title !== tab.title).concat([tab]);
  }

  /** A new spreadsheet (Create in Setup); does not need the bound spreadsheet id. */
  async createSpreadsheet(title: string): Promise<{ id: string; url: string }> {
    const res = await this.call<{ spreadsheetId?: string; spreadsheetUrl?: string }>('POST', '/spreadsheets', {
      properties: { title: title.trim() || 'accounts' },
    }, 'create spreadsheet');
    if (!res || !res.spreadsheetId) throw new SheetsError('Google Sheets did not return the new spreadsheet id', 0);
    return { id: res.spreadsheetId, url: res.spreadsheetUrl || 'https://docs.google.com/spreadsheets/d/' + res.spreadsheetId + '/edit' };
  }

  /** The tab exists, row 1 holds the header and is frozen. Returns the tab with its grid size. */
  async ensureTab<T>(spec: TabSpec<T>): Promise<TabInfo> {
    return (await this.ensure(spec)).tab;
  }

  // `fresh`: the tab was not there when this run listed the tabs, or its header was empty, so nothing a caller kept
  // about its rows (chunk prints) describes it
  private async ensure<T>(spec: TabSpec<T>): Promise<{ tab: TabInfo; fresh: boolean }> {
    const tabs = await this.knownTabs();
    let tab: TabInfo | undefined = tabs.filter((t) => t.title === spec.name)[0];
    const fresh = !tab;
    if (!tab) {
      try {
        const r = await this.call<{ replies?: { addSheet?: { properties?: SheetProps } }[] }>('POST', this.base + ':batchUpdate', {
          requests: [{ addSheet: { properties: { title: spec.name, gridProperties: { frozenRowCount: 1, columnCount: spec.columns.length } } } }],
        }, 'create tab ' + spec.name);
        const added = r && r.replies && r.replies[0] && r.replies[0].addSheet ? r.replies[0].addSheet.properties : undefined;
        tab = added ? toInfo(added) : undefined;
      } catch (e) {
        // a concurrent writer (viewer and userscript) may have added it: 400 "already exists"; others surface
        if (statusOf(e) !== 400) throw e;
      }
      // the 400 path lists the tabs again (and so refreshes this run's list)
      if (!tab) tab = (await this.listTabs()).tabs.filter((t) => t.title === spec.name)[0];
      if (!tab) throw new SheetsError('Tab ' + spec.name + ' could not be created', 0);
      this.remember(tab);
    } else if (tab.frozenRows < 1 && tab.sheetId >= 0) {
      await this.call('POST', this.base + ':batchUpdate', {
        requests: [{ updateSheetProperties: { properties: { sheetId: tab.sheetId, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } }],
      }, 'freeze header of ' + spec.name);
      tab = { ...tab, frozenRows: 1 };
      this.remember(tab);
    }
    // The header must start with this version's columns; extra columns on the right (the owner's notes, formulas)
    // are kept. A different layout is never cleared (review 2026-11-22: a hand-edited header or a viewer newer than
    // the installed script would wipe the tab): writing stops with a clear error instead
    const head = await this.call<{ values?: unknown[][] }>('GET', this.base + '/values/' + enc(spec.name, '1:1') + '?valueRenderOption=UNFORMATTED_VALUE', undefined, 'read header of ' + spec.name);
    const stored = (head && head.values && head.values[0] ? head.values[0] : []).map((v) => String(v));
    const old = previousOf(spec, stored);
    if (old) await this.relayout(spec, tab, old);
    const empty = old ? false : checkHeader(spec, stored);
    // the PUT would write exactly what is there: skipped only when the stored cells equal this version's columns
    // character for character (a cell with spaces around a name still gets rewritten, as before)
    const same = !!old || (spec.columns.length > 0 && spec.columns.every((c, i) => stored[i] === c));
    if (!same) {
      const cells = 'A1:' + spec.lastCol + '1';
      await this.call('PUT', this.base + '/values/' + enc(spec.name, cells) + '?valueInputOption=RAW', {
        range: a1(spec.name, cells),
        majorDimension: 'ROWS',
        values: [spec.columns.slice()],
      }, 'write header of ' + spec.name);
    }
    tab = await this.trimColumns(spec, tab);
    return { tab, fresh: fresh || empty };
  }

  /**
   * A tab found in a `previous` layout (columns removed since) is laid out again in this version's columns: its rows are
   * read by column name, the old layout's columns are cleared (the cells right of it, the owner's notes, stay) and the
   * header and the rows go back in one PUT, so nothing is lost before the write that follows. These tabs are small (the
   * accounts, the performance periods, the workforce years, the 9 marks)
   */
  private async relayout<T>(spec: TabSpec<T>, tab: TabInfo, old: string[]): Promise<void> {
    const last = columnLetter(old.length);
    const r = await this.call<{ values?: unknown[][] }>('GET', this.base + '/values/' + enc(spec.name, 'A2:' + last) + '?valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS', undefined, 'read the old layout of ' + spec.name);
    const rows = (r && r.values ? r.values : []).map((row) => relaid(spec, old, row) as Cell[]);
    const clear = 'A1:' + last + (tab.rows > 0 ? String(tab.rows) : '');
    await this.call('POST', this.base + '/values/' + enc(spec.name, clear) + ':clear', {}, 'clear the old layout of ' + spec.name);
    const cells = 'A1:' + spec.lastCol + (rows.length + 1);
    await this.call('PUT', this.base + '/values/' + enc(spec.name, cells) + '?valueInputOption=RAW', {
      range: a1(spec.name, cells),
      majorDimension: 'ROWS',
      values: [spec.columns.slice() as Cell[]].concat(rows),
    }, 'lay out ' + spec.name + ' again');
  }

  /**
   * The columns right of the header of one of our tabs (TAB_NAMES only, never a tab of another app or the owner's) are
   * deleted with one deleteDimension, at most once per tab per script session (the `trim` memory): every read and write
   * ends at the header's last column, so they only add empty cells to the spreadsheet's 10 million (audit question 5 b,
   * owner 2026-12-09). They are read first, formulas as written: when any cell there holds something, nothing is
   * deleted and the tab is remembered as 'notes'. A failed trim never fails the write it rides on
   */
  private async trimColumns<T>(spec: TabSpec<T>, tab: TabInfo): Promise<TabInfo> {
    const memo = this.opts.trim;
    const width = spec.columns.length;
    if (!memo || memo.has(spec.name) || TAB_NAMES.indexOf(spec.name) < 0 || tab.sheetId < 0 || width < 1 || tab.cols <= width) return tab;
    try {
      const past = columnLetter(width + 1) + '1:' + columnLetter(tab.cols);
      const r = await this.call<{ values?: unknown[][] }>('GET', this.base + '/values/' + enc(spec.name, past) + '?valueRenderOption=FORMULA&majorDimension=ROWS', undefined, 'read the columns right of the header of ' + spec.name);
      const filled = (r && r.values ? r.values : []).some((row) => (row || []).some((v) => v !== null && v !== undefined && String(v).trim() !== ''));
      if (filled) { memo.set(spec.name, 'notes'); return tab; }
      await this.call('POST', this.base + ':batchUpdate', {
        requests: [{ deleteDimension: { range: { sheetId: tab.sheetId, dimension: 'COLUMNS', startIndex: width, endIndex: tab.cols } } }],
      }, 'delete the empty columns of ' + spec.name);
      memo.set(spec.name, 'trimmed');
      const next = { ...tab, cols: width };
      this.remember(next);
      return next;
    } catch {
      memo.set(spec.name, 'failed');
      return tab;
    }
  }

  /**
   * Every record of a tab (rows 2..), rows without an id skipped. Row 1 comes in the same request and must pass the header
   * rule of the writer (checkHeader): a column inserted by hand would shift every value, so the read stops with a 409
   * instead (review FT12, 2026-12-08); an empty header reads the rows as they are
   */
  async readRows<T>(spec: TabSpec<T>): Promise<T[]> {
    const r = await this.call<{ values?: unknown[][] }>('GET', this.base + '/values/' + enc(spec.name, 'A1:' + readEnd(spec)) + '?valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS', undefined, 'read ' + spec.name);
    return recordsOf(spec, r && r.values ? r.values : []);
  }

  /**
   * The records of several tabs in ONE values:batchGet (a first load read 15 tabs in 15 calls), in the order of `specs`; each
   * tab passes the header rule of readRows. A tab not created yet fails the whole batch with a 400: then every tab is read
   * alone and a missing one reads as empty (other errors surface). A single tab is a plain readRows
   */
  async readMany(specs: readonly TabSpec<any>[]): Promise<unknown[][]> {
    if (specs.length === 0) return [];
    const alone = async (): Promise<unknown[][]> => Promise.all(specs.map((spec) => this.readRows(spec).catch((e: unknown): unknown[] => { if (statusOf(e) === 400) return []; throw e; })));
    if (specs.length === 1) return alone();
    const ranges = specs.map((spec) => 'ranges=' + enc(spec.name, 'A1:' + readEnd(spec))).join('&');
    let r: { valueRanges?: { values?: unknown[][] }[] };
    try {
      r = await this.call('GET', this.base + '/values:batchGet?' + ranges + '&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS', undefined, 'read ' + specs.map((spec) => spec.name).join(', '));
    } catch (e) {
      if (statusOf(e) === 400) return alone();
      throw e;
    }
    const got = r && r.valueRanges ? r.valueRanges : [];
    if (got.length !== specs.length) return alone();
    return specs.map((spec, i) => recordsOf(spec, got[i]!.values ?? []));
  }

  /** Every record of a tab with its sheet row number, and the last row that holds anything (1 = only the header). Rows without an id are skipped. */
  async readRowsAt<T>(spec: TabSpec<T>): Promise<{ rows: { row: number; rec: T }[]; last: number }> {
    const r = await this.call<{ values?: unknown[][] }>('GET', this.base + '/values/' + enc(spec.name, 'A2:' + spec.lastCol) + '?valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS', undefined, 'read ' + spec.name);
    const values = r && r.values ? r.values : [];
    const rows: { row: number; rec: T }[] = [];
    values.forEach((cells, i) => {
      const rec = spec.fromRow(cells);
      if (rec) rows.push({ row: i + 2, rec });
    });
    return { rows, last: values.length + 1 };
  }

  /**
   * A batch of edits to a tab that ensureTab returned: the changed rows and the rows to blank in ONE values:batchUpdate (rows next
   * to each other share a range), and the new rows from `appendAt` on in PUTs of under CHUNK_CHARS (the grid grows first, so a part
   * past its last row is no 400). Nothing else in the tab is touched, so a request count is 0 to 2 + parts, never one a row
   */
  async writeRowEdits<T>(spec: TabSpec<T>, tab: TabInfo, edits: { updates: { row: number; cells: Cell[] }[]; clears: number[]; appendAt: number; appends: Cell[][] }): Promise<void> {
    const blank: Cell[] = spec.columns.map(() => '');
    await this.writeRowsAt(spec, edits.updates.concat(edits.clears.map((row) => ({ row, cells: blank }))));
    const need = edits.appendAt - 1 + edits.appends.length;
    if (edits.appends.length && need > tab.rows && tab.sheetId >= 0) {
      await this.call('POST', this.base + ':batchUpdate', { requests: [{ appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: need - tab.rows } }] }, 'add rows to ' + spec.name);
      this.remember({ ...tab, rows: need });
    }
    for (let start = 0; start < edits.appends.length;) {
      let size = 0;
      let end = start;
      while (end < edits.appends.length && (end === start || size < chunkChars)) { size += JSON.stringify(edits.appends[end]).length; end += 1; }
      const cells = 'A' + (edits.appendAt + start) + ':' + spec.lastCol + (edits.appendAt + end - 1);
      await this.call('PUT', this.base + '/values/' + enc(spec.name, cells) + '?valueInputOption=RAW', { range: a1(spec.name, cells), majorDimension: 'ROWS', values: edits.appends.slice(start, end) }, 'add rows to ' + spec.name);
      start = end;
    }
  }

  /**
   * These rows (by sheet row number, inside the grid) in ONE values:batchUpdate per part under CHUNK_CHARS, rows next to each other in
   * one range, with no read first and nothing else in the tab touched. A range past the grid or a missing tab is a 400. `col`: the
   * 0-based column the cells start at (default A), so a write can leave the cells left of it as they are (fidelity_updates
   * checked_at, review FT3)
   */
  async writeRowsAt<T>(spec: TabSpec<T>, rows: { row: number; cells: Cell[]; col?: number }[]): Promise<void> {
    const changed = rows.slice().sort((a, b) => a.row - b.row);
    const data: { range: string; majorDimension: string; values: Cell[][] }[] = [];
    let lastCol = -1;
    changed.forEach((e) => {
      const col = e.col ?? 0;
      const last = data[data.length - 1];
      const lastRow = last ? Number(/(\d+)$/.exec(last.range)![1]) : -1;
      if (last && lastRow === e.row - 1 && lastCol === col && last.values[0]!.length === e.cells.length) {
        last.values.push(e.cells);
        last.range = last.range.replace(/\d+$/, String(e.row));
      } else {
        data.push({ range: a1(spec.name, columnLetter(col + 1) + e.row + ':' + columnLetter(col + e.cells.length) + e.row), majorDimension: 'ROWS', values: [e.cells] });
        lastCol = col;
      }
    });
    for (let start = 0; start < data.length;) {
      let size = 0;
      let end = start;
      while (end < data.length && (end === start || size < chunkChars)) { size += JSON.stringify(data[end]!.values).length; end += 1; }
      await this.call('POST', this.base + '/values:batchUpdate', { valueInputOption: 'RAW', data: data.slice(start, end) }, 'update rows of ' + spec.name);
      start = end;
    }
  }

  /**
   * Replace the tab's rows with these records: header ensured, rows 2..n+1 in one PUT (the grid grows as
   * needed), then the old rows past n+1 cleared up to the grid row count. Duplicate ids: the last one wins.
   * `prev` (fidelity_transactions only): the chunk prints of the last successful write of this tab to this spreadsheet;
   * the parts before the first one that differs are not sent again, and the prints of this write come back in `chunks`.
   * Without `prev` every part is written, as always. The accepted limit, the same as the per-set prints have for whole
   * sets: rows changed by hand in the sheet are not repaired while their part is unchanged on our side. A tab created
   * in this run, an empty header or a grid shorter than the stored parts write everything
   */
  async writeAll<T>(spec: TabSpec<T>, records: T[], prev?: ChunkPrint[]): Promise<{ written: number; chunks?: ChunkPrint[] }> {
    const { tab, fresh } = await this.ensure(spec);
    return this.writeRows(spec, tab, records, prev ? (fresh ? [] : prev) : undefined);
  }

  private async writeRows<T>(spec: TabSpec<T>, tab: TabInfo, records: T[], prev?: ChunkPrint[]): Promise<{ written: number; chunks?: ChunkPrint[] }> {
    const rows = dedupe(spec, records).map(spec.toRow);
    const chunks: ChunkPrint[] | undefined = prev ? [] : undefined;
    // the stored parts are trusted only while the grid still reaches their last row (a shrunk tab writes everything)
    const lastPrev = prev && prev.length ? prev[prev.length - 1]! : null;
    let skipping = !!lastPrev && tab.rows >= lastPrev.start + lastPrev.count - 1;
    // A PUT grows the grid only when it starts inside it: a later part that starts past the last grid row is a 400
    // "exceeds grid limits" (seen live 2026-11-26: fidelity_transactions, part 2 at row 7037 of a 7036 row grid, its
    // unchanged part 1 not sent). So the grid gets the missing rows first
    if (rows.length + 1 > tab.rows && tab.sheetId >= 0) {
      await this.call('POST', this.base + ':batchUpdate', {
        requests: [{ appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: rows.length + 1 - tab.rows } }],
      }, 'add rows to ' + spec.name);
    }
    // big tabs go in parts (fidelity: ~1,100 positions with every field are a few MB), each PUT under about 1 MB
    let start = 0;
    let part = 0;
    while (start < rows.length) {
      let end = start;
      let size = 0;
      const json: string[] = [];
      while (end < rows.length && (end === start || size < chunkChars)) { const j = JSON.stringify(rows[end]); json.push(j); size += j.length; end += 1; }
      const cells = 'A' + (start + 2) + ':' + spec.lastCol + (end + 1);
      let send = true;
      if (chunks) {
        const c: ChunkPrint = { start: start + 2, count: end - start, print: printOf('[' + json.join(',') + ']', end - start) };
        chunks.push(c);
        const old = prev![part];
        // the first part that differs and every part after it are written
        if (skipping && old && old.start === c.start && old.count === c.count && old.print === c.print) send = false;
        else skipping = false;
      }
      if (send) {
        await this.call('PUT', this.base + '/values/' + enc(spec.name, cells) + '?valueInputOption=RAW', {
          range: a1(spec.name, cells),
          majorDimension: 'ROWS',
          values: rows.slice(start, end) as Cell[][],
        }, 'write ' + spec.name);
      }
      start = end;
      part += 1;
    }
    // the PUT only adds grid rows up to n+1, so the grid size seen before it bounds the old tail
    if (tab.rows > rows.length + 1) {
      const tail = 'A' + (rows.length + 2) + ':' + spec.lastCol + tab.rows;
      await this.call('POST', this.base + '/values/' + enc(spec.name, tail) + ':clear', {}, 'clear the tail of ' + spec.name);
    }
    // a write past the grid grew it: a later write of this tab in the same run clears its tail up to the new size
    if (rows.length + 1 > tab.rows) this.remember({ ...tab, rows: rows.length + 1 });
    return chunks ? { written: rows.length, chunks } : { written: rows.length };
  }

  /** Read the tab, merge the records in by id, write it back. */
  async upsertById<T>(spec: TabSpec<T>, records: T[], options?: UpsertOptions<T>): Promise<{ inserted: number; updated: number; total: number }> {
    const { tab } = await this.ensure(spec);
    const stored = await this.readRows(spec);
    const merge = options && options.merge;
    const order: string[] = [];
    const byId = new Map<string, T>();
    stored.forEach((r) => {
      const id = spec.idOf(r);
      if (!byId.has(id)) order.push(id);
      byId.set(id, r);
    });
    const storedIds = new Set<string>(order);
    const counted = new Set<string>();
    let inserted = 0;
    let updated = 0;
    records.forEach((r) => {
      const id = spec.idOf(r);
      const old = byId.get(id);
      if (old === undefined) order.push(id);
      if (!counted.has(id)) {
        counted.add(id);
        if (storedIds.has(id)) updated += 1;
        else inserted += 1;
      }
      byId.set(id, old !== undefined && merge ? merge(old, r) : r);
    });
    const all = order.map((id) => byId.get(id) as T);
    if (options && options.sort) all.sort(options.sort);
    await this.writeRows(spec, tab, all);
    return { inserted, updated, total: all.length };
  }
}

/**
 * The header rule of every tab, for the writer (ensure) and the reader (readRows): the stored row 1 must start with this
 * version's columns; extra columns on the right (the owner's notes, formulas) are kept. Also ours: a header this tab had
 * before (the same columns in the same places, renamed since), and one that only lacks the columns this version added at
 * the end. A different layout throws a 409, never a wipe (review 2026-11-22: a hand-edited header or a viewer newer than
 * the installed script would wipe the tab). True when the header is empty
 */
function checkHeader<T>(spec: Pick<TabSpec<T>, 'name' | 'columns' | 'earlier'>, stored: string[]): boolean {
  const ours = stored.map((v) => v.trim()).slice(0, spec.columns.length);
  const empty = ours.every((v) => v === '');
  const filled = ours.filter((v) => v !== '').length;
  const startOf = (h: string[]): boolean => filled > 0 && ours.every((v, i) => (i < filled ? v === h[i] : v === ''));
  const earlier = (spec.earlier ?? []).some((h) => h.join('\u0001') === ours.join('\u0001') || startOf(h)) || startOf(spec.columns);
  if (!empty && !earlier && ours.join('\u0001') !== spec.columns.join('\u0001')) {
    throw new SheetsError(`${spec.name}: its header differs from this version (${ours.slice(0, 4).join(', ')}…): update the script and the page to the same version, or rename the tab to start it fresh`, 409);
  }
  return empty;
}

/**
 * The previous layout (TabSpec.previous) the stored row 1 starts with, or null. Looked at before the header rule: a layout
 * that only lost columns at its end starts with this version's columns too, and its old cells must not stay as notes
 */
function previousOf<T>(spec: Pick<TabSpec<T>, 'previous'>, stored: string[]): string[] | null {
  const head = stored.map((v) => v.trim());
  return (spec.previous ?? []).find((h) => h.length > 0 && h.every((c, i) => head[i] === c)) ?? null;
}

/** the last column a read asks for: this version's, or the widest previous layout's, so an old tab reads in full */
function readEnd<T>(spec: Pick<TabSpec<T>, 'columns' | 'previous'>): string {
  return columnLetter(Math.max(spec.columns.length, ...(spec.previous ?? []).map((h) => h.length)));
}

/** a row of an old layout in this version's columns, by name (a column the old layout lacks is empty) */
function relaid<T>(spec: Pick<TabSpec<T>, 'columns'>, old: string[], row: unknown[]): unknown[] {
  return spec.columns.map((c) => { const i = old.indexOf(c); const v = i < 0 ? undefined : row[i]; return v === undefined || v === null ? '' : v; });
}

/**
 * the records of a tab read from A1: row 1 must pass the header rule (checkHeader) or be a previous layout, whose rows are
 * read by column name; the rows without an id are skipped
 */
function recordsOf<T>(spec: TabSpec<T>, values: unknown[][]): T[] {
  const head = (values[0] ?? []).map((v) => String(v));
  const old = previousOf(spec, head);
  if (!old) checkHeader(spec, head);
  const out: T[] = [];
  values.slice(1).forEach((row) => {
    const rec = spec.fromRow(old ? relaid(spec, old, row) : row);
    if (rec) out.push(rec);
  });
  return out;
}

function dedupe<T>(spec: TabSpec<T>, records: T[]): T[] {
  if (spec.repeats) return records;
  const last = new Map<string, number>();
  records.forEach((r, i) => last.set(spec.idOf(r), i));
  return records.filter((r, i) => last.get(spec.idOf(r)) === i);
}
