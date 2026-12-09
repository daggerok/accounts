/// <reference lib="esnext" />
// A tiny in-memory Sheets v4 for the tests (moved out of client.test.ts so the sync and userscript tests write to the
// same fake): tabs with a grid row count, values by row; enough for the calls the client makes. Each call is kept with
// the size of its body, so a test can count the requests and the bytes a write sends
import type { FetchLike } from './client';

// cols: the grid's column count, said in the tab list only when a test sets it (a tab added here gets the asked width)
type FakeTab = { sheetId: number; rows: number; frozen: number; values: unknown[][]; cols?: number };
export type FakeCall = { method: string; url: string; body: unknown; auth: string; bytes: number };

export function fakeSheets(opts: { expiredTokens?: string[]; gridRows?: number } = {}) {
  const tabs: Record<string, FakeTab> = {};
  const calls: FakeCall[] = [];
  // a request that fails once with this status when the test sets it (a write cut short)
  const failures: Array<{ when: (c: FakeCall) => boolean; status: number }> = [];
  let nextId = 1;
  const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const rangeOf = (url: string): { tab: string; r1: number; r2: number } => {
    const m = /\/values\/([^?:]+)/.exec(url);
    return parseA1(decodeURIComponent(m ? m[1]! : ''));
  };
  const parseA1 = (a1: string): { tab: string; r1: number; r2: number } => {
    // whole tab ("'fidelity_rate'") and whole rows ("'fidelity_rate'!1:1"), as the client uses for old layouts
    if (a1.indexOf('!') === -1) return { tab: a1.replace(/^'|'$/g, ''), r1: 1, r2: -1 };
    const rows = /^(.+)!(\d+):(\d+)$/.exec(a1);
    if (rows) return { tab: rows[1]!.replace(/^'|'$/g, ''), r1: Number(rows[2]), r2: Number(rows[3]) };
    const p = /^(.+)!([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?$/.exec(a1);
    if (!p) throw new Error('bad range ' + a1);
    return { tab: p[1]!.replace(/^'|'$/g, ''), r1: Number(p[3]), r2: p[5] ? Number(p[5]) : Infinity };
  };
  // the 0-based column a range starts at ("'tab'!C2:E2" -> 2), 0 for a whole tab or whole rows
  const colOf = (a1: string): number => {
    const m = /!([A-Z]+)\d/.exec(a1);
    return m ? m[1]!.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : 0;
  };
  // the 0-based last column of a range ("'tab'!C2:E" -> 4), -1 when it names none
  const endColOf = (a1: string): number => {
    const m = /:([A-Z]+)\d*$/.exec(a1);
    return m ? m[1]!.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : -1;
  };
  const fetch: FetchLike = async (url, init) => {
    const method = (init && init.method) || 'GET';
    const headers = (init && init.headers) as Record<string, string>;
    const auth = headers.Authorization!;
    const raw = init && typeof init.body === 'string' ? init.body : '';
    const body: unknown = raw ? JSON.parse(raw) : undefined;
    const call: FakeCall = { method, url, body, auth, bytes: raw.length };
    calls.push(call);
    if ((opts.expiredTokens || []).some((t) => auth === 'Bearer ' + t)) return json(401, { error: { message: 'Request had invalid authentication credentials.' } });
    const failing = failures.findIndex((f) => f.when(call));
    if (failing !== -1) {
      const f = failures.splice(failing, 1)[0]!;
      return json(f.status, { error: { message: 'The service is currently unavailable.' } });
    }
    if (method === 'GET' && /\/spreadsheets\/[^/]+\?fields=/.test(url)) {
      return json(200, {
        properties: { title: 'Book' },
        sheets: Object.keys(tabs).map((t) => ({ properties: { title: t, sheetId: tabs[t]!.sheetId, gridProperties: { rowCount: tabs[t]!.rows, frozenRowCount: tabs[t]!.frozen || undefined, columnCount: tabs[t]!.cols } } })),
      });
    }
    // values:batchUpdate: each data range is written like a PUT (a range that starts inside the grid grows it)
    if (method === 'POST' && url.endsWith('/values:batchUpdate')) {
      const data = (body as { data: Array<{ range: string; values: unknown[][] }> }).data;
      for (const d of data) {
        const r = parseA1(d.range);
        const tab = tabs[r.tab];
        if (!tab) return json(400, { error: { message: 'Unable to parse range: ' + r.tab } });
        if (r.r1 > tab.rows) return json(400, { error: { message: `Range (${r.tab}!A${r.r1}) exceeds grid limits. Max rows: ${tab.rows}` } });
        // a range may start right of column A (C2:E2): its cells land from that column on
        const c1 = colOf(d.range);
        d.values.forEach((row, i) => { const next = (tab.values[r.r1 - 1 + i] || []).slice(); for (let k = next.length; k < c1; k++) next[k] = ''; row.forEach((v, j) => { next[c1 + j] = v; }); tab.values[r.r1 - 1 + i] = next; });
        tab.rows = Math.max(tab.rows, r.r1 - 1 + d.values.length);
      }
      return json(200, { totalUpdatedRows: data.reduce((n, d) => n + d.values.length, 0) });
    }
    if (method === 'POST' && url.endsWith(':batchUpdate')) {
      const req = (body as { requests: Record<string, { properties: { title?: string; sheetId?: number; gridProperties?: { frozenRowCount?: number; columnCount?: number } } }>[] }).requests[0]!;
      // deleteDimension of columns: the grid gets narrower and the cells of those columns go, the ones right of them move left
      const cut = (req as unknown as { deleteDimension?: { range: { sheetId: number; dimension: string; startIndex: number; endIndex: number } } }).deleteDimension;
      if (cut && cut.range.dimension === 'COLUMNS') {
        const t = Object.keys(tabs).find((k) => tabs[k]!.sheetId === cut.range.sheetId);
        if (!t) return json(400, { error: { message: 'No grid with id: ' + cut.range.sheetId } });
        const tab = tabs[t]!;
        if (tab.cols !== undefined && cut.range.endIndex > tab.cols) return json(400, { error: { message: 'Invalid requests[0].deleteDimension: range exceeds grid limits' } });
        tab.values = tab.values.map((row) => { const next = (row || []).slice(); next.splice(cut.range.startIndex, cut.range.endIndex - cut.range.startIndex); return next; });
        if (tab.cols !== undefined) tab.cols -= cut.range.endIndex - cut.range.startIndex;
        return json(200, { replies: [{}] });
      }
      const grow = (req as unknown as { appendDimension?: { sheetId: number; dimension: string; length: number } }).appendDimension;
      if (grow) {
        Object.keys(tabs).forEach((t) => { if (tabs[t]!.sheetId === grow.sheetId) tabs[t]!.rows += grow.length; });
        return json(200, { replies: [{}] });
      }
      if (req.addSheet) {
        const title = req.addSheet.properties.title || '';
        if (tabs[title]) return json(400, { error: { message: 'A sheet with the name "' + title + '" already exists.' } });
        const grid = req.addSheet.properties.gridProperties || {};
        tabs[title] = { sheetId: nextId++, rows: opts.gridRows || 1000, frozen: grid.frozenRowCount || 0, values: [], cols: grid.columnCount || 26 };
        return json(200, { replies: [{ addSheet: { properties: { title, sheetId: tabs[title]!.sheetId, gridProperties: { rowCount: tabs[title]!.rows, frozenRowCount: tabs[title]!.frozen, columnCount: tabs[title]!.cols } } } }] });
      }
      if (req.updateSheetProperties) {
        const id = req.updateSheetProperties.properties.sheetId;
        Object.keys(tabs).forEach((t) => { if (tabs[t]!.sheetId === id) tabs[t]!.frozen = 1; });
        return json(200, { replies: [{}] });
      }
    }
    // values:batchGet: the ranges in the order asked; one tab that does not exist fails the whole batch, like the real API
    if (method === 'GET' && url.indexOf('/values:batchGet?') !== -1) {
      const asked = new URL(url).searchParams.getAll('ranges').map((a) => parseA1(a));
      const missing = asked.find((r) => !tabs[r.tab]);
      if (missing) return json(400, { error: { message: 'Unable to parse range: ' + missing.tab } });
      return json(200, { valueRanges: asked.map((r) => {
        const rows = tabs[r.tab]!.values.slice(r.r1 - 1);
        while (rows.length && !(rows[rows.length - 1] || []).length) rows.pop();
        return rows.length ? { values: rows.map((x) => x || []) } : {};
      }) });
    }
    if (url.indexOf('/values/') !== -1) {
      const r = rangeOf(url);
      const tab = tabs[r.tab];
      if (!tab) return json(400, { error: { message: 'Unable to parse range: ' + r.tab } });
      if (method === 'PUT') {
        const values = (body as { values: unknown[][] }).values;
        // like the real API: a range that starts inside the grid grows it, one that starts past its last row is refused
        if (r.r1 > tab.rows) return json(400, { error: { message: `Range (${r.tab}!A${r.r1}) exceeds grid limits. Max rows: ${tab.rows}` } });
        // like the real API: only the cells of the range change, cells to the right of it stay (ranges start at A)
        values.forEach((row, i) => { const next = (tab.values[r.r1 - 1 + i] || []).slice(); row.forEach((v, j) => { next[j] = v; }); tab.values[r.r1 - 1 + i] = next; });
        tab.rows = Math.max(tab.rows, r.r1 - 1 + values.length);
        return json(200, { updatedRows: values.length });
      }
      if (method === 'POST' && url.indexOf(':clear') !== -1) {
        if (r.r2 === -1) { tab.values = []; return json(200, {}); }
        if (r.r2 > tab.rows) return json(400, { error: { message: 'Range exceeds grid limits' } });
        // like the real API: only the cells of the range go, the ones right of it (the owner's notes) stay
        const a1 = decodeURIComponent((/\/values\/([^?]+):clear/.exec(url) || ['', ''])[1]!);
        const c1 = colOf(a1);
        const c2 = endColOf(a1);
        for (let i = r.r1 - 1; i < Math.min(r.r2, tab.values.length); i++) {
          const row = (tab.values[i] || []).slice();
          if (c2 < 0 || c2 + 1 >= row.length) row.length = Math.min(row.length, c1);
          else for (let k = c1; k <= c2; k++) row[k] = '';
          tab.values[i] = row;
        }
        return json(200, {});
      }
      if (method === 'GET') {
        // a range that starts right of column A (N1:Z) gets only its own columns, with the empty rows at its end dropped
        const a1 = decodeURIComponent((/\/values\/([^?:]+(?::[A-Z]+\d*)?)/.exec(url) || ['', ''])[1]!);
        const c1 = colOf(a1);
        const c2 = endColOf(a1);
        const rows = tab.values.slice(r.r1 - 1).map((x) => (c1 > 0 ? (x || []).slice(c1, c2 < 0 ? undefined : c2 + 1) : x));
        if (c1 > 0) rows.forEach((x) => { while (x.length && (x[x.length - 1] === '' || x[x.length - 1] === undefined)) x.pop(); });
        while (rows.length && !(rows[rows.length - 1] || []).length) rows.pop();
        return json(200, rows.length ? { values: rows.map((x) => x || []) } : {});
      }
    }
    return json(404, { error: { message: 'Requested entity was not found.' } });
  };
  return { tabs, calls, fetch, failures };
}

/** what a reader of the sheet sees: each tab's rows with trailing empty cells and empty rows at the end dropped */
export function sheetState(tabs: Record<string, FakeTab>): Record<string, unknown[][]> {
  const out: Record<string, unknown[][]> = {};
  Object.keys(tabs).sort().forEach((t) => {
    const rows = tabs[t]!.values.map((r) => {
      const row = (r || []).slice();
      while (row.length && (row[row.length - 1] === undefined || row[row.length - 1] === '')) row.pop();
      return row;
    });
    while (rows.length && !rows[rows.length - 1]!.length) rows.pop();
    out[t] = rows;
  });
  return out;
}
