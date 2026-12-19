/// <reference lib="esnext" />
// The positions grid (ag-grid) keeps the raw row objects of Fidelity's own positions answer in the page's JavaScript
// world, not in the DOM, so a tiny reader runs in the page: it only READS the grid's row data (forEachNode) and posts
// a copy to the content side when it changed and stayed the same for one more tick (quotes columns fill a little
// after the rows), or at once when asked. It sends no request and touches nothing on the page; the context watcher next
// to it (contextWatcher) looks at the page's own requests and changes none of them.
// GM_addElement puts it in the page past the site's CSP (twitter 2.2.4 lesson); GM_* through typeof in try/catch
export const PAGE_TAG = 'accounts-page';

declare const GM_addElement: ((tag: string, attrs: Record<string, string>) => HTMLElement) | undefined;

// runs in the page: keep it self-contained (no imports, no closures over the bundle). A cheap signature (row count,
// summed values, filled quote columns) decides "changed" and "stable"; the 5 MB copy is made only to post it
export function pageReader(tag: string): void {
  let posted = '';
  let seen = '';
  type Cell = { val?: unknown } | undefined;
  type Api = { forEachNode?: (fn: (n: { data?: Record<string, Cell> }) => void) => void };
  // A page may hold more than one ag-grid (seen live 2026-11-26 under another login: the first grid's rows had no
  // rowType at all). Every grid on the page is looked at, and the positions grid is the one whose rows say their kind;
  // when none does, the biggest one that still looks like positions goes out so the contract check can say what it
  // found instead. A grid of another kind is never read (owner 2026-11-27: the popup "the grid that was read is not the
  // positions one (82 rows ... fields acctNum, amtDetail, brokerageDetail": an activity table), and nothing is read
  // on another page: Fidelity changes pages without a reload, so the reader lives on after Positions is left
  const POSITION_FIELDS = ['actNum', 'sym', 'curVal', 'qty'];
  // The Closed positions view of the same page (owner 2026-12-18, a toast "Fidelity changed something this script
  // reads: no ACCOUNT rows; POSITION.qty is gone; ..." while that view was open) is an ag-grid too, its rows say their
  // kind (POSITION, ACCOUNT_TOTAL, NO_CLOSED_POSITIONS, SPACER, GRAND_TOTAL) but carry realized gains, not holdings:
  // cost cstBasCloPos, proceedsAmt, totGLCloPos and no qty, lstPrc or curVal. Such a grid is never read as positions;
  // when it is the only one, nothing goes out but one 'view' note, so no false alarm and nothing is written
  const CLOSED_FIELDS = ['cstBasCloPos', 'proceedsAmt', 'totGLCloPos'];
  const isClosed = (rows: Array<Record<string, Cell>>) => rows.some((r) => (r as Record<string, unknown>).rowType === 'NO_CLOSED_POSITIONS' || CLOSED_FIELDS.some((f) => f in r));
  let closedSeen = false;
  let closedTold = false;
  const read = (): Array<Record<string, Cell>> | null => {
    closedSeen = false;
    if (location.pathname.indexOf('/portfolio/positions') < 0) return null;
    const apis: Api[] = [];
    document.querySelectorAll('.ag-row').forEach((row) => {
      const key = Object.getOwnPropertyNames(row).filter((k) => k.indexOf('__AG_') === 0)[0];
      const comp = key ? (row as unknown as Record<string, { renderedRow?: { beans?: { gridApi?: Api } } }>)[key] : undefined;
      const api = comp && comp.renderedRow && comp.renderedRow.beans && comp.renderedRow.beans.gridApi;
      if (api && typeof api.forEachNode === 'function' && apis.indexOf(api) < 0) apis.push(api);
    });
    if (!apis.length) return null;
    let best: Array<Record<string, Cell>> | null = null;
    for (let i = 0; i < apis.length; i++) {
      const rows: Array<Record<string, Cell>> = [];
      apis[i]!.forEachNode!((n) => { if (n && n.data) rows.push(n.data); });
      if (isClosed(rows)) { closedSeen = true; continue; }
      if (rows.some((r) => typeof (r as Record<string, unknown>).rowType === 'string')) return rows;
      const alike = rows.some((r) => POSITION_FIELDS.some((f) => f in r));
      if (alike && (!best || rows.length > best.length)) best = rows;
    }
    return best;
  };
  // The copy that goes out holds data only (owner 2026-12-18, the Closed positions view: "Page read failed: TypeError:
  // Converting circular structure to JSON ... property 'context' -> object with constructor 'zr' --- property 'beans'
  // closes the circle"): a row there carried a piece of ag-grid itself, its beans whose context points back to them.
  // Fidelity's rows come from its JSON answers, and JSON has no circles: an object on a circle is the page's machinery,
  // left out whole (the first object of the circle under the row: the beans, not only the field that closes it), and so
  // is anything deeper than DEEP levels. Each place left out is named in `left`, so nothing is dropped unseen. The rest
  // goes as JSON.stringify writes it: own fields, functions and undefined left out, a Date as its JSON text. Data sits
  // 5 levels deep at most (meta.distributionEvents.dividend.exDate.val); parse.ts flattens 4 levels of objects
  const DEEP = 8;
  type Walk = { left: string[]; bad: object[]; path: object[]; cut: object | null };
  const note = (w: Walk, at: string) => { if (w.left.indexOf(at) < 0 && w.left.length < 20) w.left.push(at); };
  const copy = (v: unknown, at: string, depth: number, w: Walk): unknown => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v !== 'object') return undefined; // a function, undefined, a symbol: JSON leaves them out too
    const json = (v as { toJSON?: () => unknown }).toJSON;
    if (typeof json === 'function') return copy(json.call(v), at, depth, w);
    if (w.bad.indexOf(v) >= 0 || depth >= DEEP) { note(w, at); return undefined; }
    // a circle: unwind to the object it comes back to, everything on the way is machinery
    if (w.path.indexOf(v) >= 0) { w.cut = v; return undefined; }
    w.path.push(v);
    const list = Array.isArray(v);
    const keys = list ? null : Object.keys(v);
    const n = list ? (v as unknown[]).length : keys!.length;
    const out: unknown[] | Record<string, unknown> = list ? [] : {};
    for (let i = 0; i < n; i++) {
      const k = list ? '' : keys![i]!;
      const place = list ? at : at ? `${at}.${k}` : k;
      const c = copy(list ? (v as unknown[])[i] : (v as Record<string, unknown>)[k], place, depth + 1, w);
      // a field of the row that leads back to the row: only that field goes, the row stays
      if (w.cut === v && depth === 0) { note(w, place); w.cut = null; continue; }
      if (w.cut) break;
      if (list) (out as unknown[]).push(c === undefined ? null : c);
      else if (c !== undefined) (out as Record<string, unknown>)[k] = c;
    }
    w.path.pop();
    if (!w.cut) return out;
    w.bad.push(v);
    if (w.cut === v) { w.cut = null; note(w, at); }
    return undefined;
  };
  /** the rows as plain data, and the places left out as machinery */
  const plain = (rows: Array<Record<string, Cell>>): { rows: unknown[]; left: string[] } => {
    const w: Walk = { left: [], bad: [], path: [], cut: null };
    const out: unknown[] = [];
    rows.forEach((r) => { const c = copy(r, '', 0, w); if (c !== undefined) out.push(c); });
    return { rows: out, left: w.left };
  };
  const filled = (c: Cell) => !!c && c.val !== undefined && c.val !== null && c.val !== '--';
  const signature = (rows: Array<Record<string, Cell>>): string => {
    let value = 0;
    let quotes = 0;
    rows.forEach((r) => {
      const v = r.curVal && typeof r.curVal.val === 'number' ? r.curVal.val : 0;
      value += v;
      if (filled(r.marketCap)) quotes += 1;
      if (filled(r.exDvDte)) quotes += 1;
    });
    return `${rows.length}|${value.toFixed(2)}|${quotes}`;
  };
  const tick = (force: boolean) => {
    try {
      const rows = read();
      if (!rows || !rows.length) {
        // told once each time the page turns to that view (and again when asked), so the panel can say why nothing is read
        if (closedSeen && (force || !closedTold)) window.postMessage({ source: tag, type: 'view', view: 'closed' }, location.origin);
        closedTold = closedSeen;
        return;
      }
      closedTold = false;
      const sig = signature(rows);
      // post once the copy is stable for two ticks, and again only when it changes
      if (!force && (sig !== seen || sig === posted)) { seen = sig; return; }
      seen = sig;
      posted = sig;
      const data = plain(rows);
      window.postMessage({ source: tag, type: 'grid', json: JSON.stringify(data.rows), left: data.left, forced: force }, location.origin);
    } catch (e) {
      window.postMessage({ source: tag, type: 'error', message: String(e).slice(0, 300) }, location.origin);
    }
  };
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && e.data && e.data.source === `${tag}-ask`) tick(true);
  });
  setInterval(() => tick(false), 3000);
}

/**
 * page world: tells the script the pico and externalCustId of the page's own poswebex POSTs; changes no request.
 * The closed positions reads (shared/realized.ts) need the values the page sends with its own requests under
 * /ftgw/digital/positions/poswebex/api/: pico and externalCustId of the body and the x-csrf-token header (step 0 of plan
 * closed-positions: no place in the page state holds the first two; the token, when a request carries none, is
 * window.ap126216PWE.ctoken). Each wrapper does its own work inside try and ALWAYS calls the original with the same
 * this and arguments and returns its result. Nothing is logged or kept beyond the last values posted
 */
export function contextWatcher(tag: string): void {
  type Xhr = XMLHttpRequest & Record<string, unknown>;
  const proto = window.XMLHttpRequest.prototype as unknown as Xhr;
  if (Object.prototype.hasOwnProperty.call(proto, '__accountsContext')) return; // installed once
  try { Object.defineProperty(proto, '__accountsContext', { value: true }); } catch { return; }
  const POSWEB = '/ftgw/digital/positions/poswebex/api/';
  const TOKEN = 'x-csrf-token';
  const urls = new WeakMap<object, string>();
  const tokens = new WeakMap<object, string>();
  let last = '';
  const pageToken = (): string => {
    try {
      const t = ((window as unknown as Record<string, { ctoken?: unknown } | undefined>).ap126216PWE ?? {}).ctoken;
      return typeof t === 'string' ? t : '';
    } catch {
      return '';
    }
  };
  // the token of a fetch's own headers: a Headers object, a list of pairs or a plain object, the name in any case
  const headerToken = (h: unknown): string => {
    if (!h) return '';
    if (typeof Headers !== 'undefined' && h instanceof Headers) return h.get(TOKEN) ?? '';
    const pairs: unknown[] = Array.isArray(h) ? h : Object.keys(h as object).map((k) => [k, (h as Record<string, unknown>)[k]]);
    const hit = pairs.find((p) => Array.isArray(p) && String(p[0]).toLowerCase() === TOKEN) as unknown[] | undefined;
    return hit && typeof hit[1] === 'string' ? hit[1] : '';
  };
  const seen = (url: unknown, body: unknown, token: string): void => {
    if (typeof body !== 'string' || url === undefined || url === null) return;
    if (new URL(String(url), location.href).pathname.indexOf(POSWEB) !== 0) return;
    let o: unknown;
    try { o = JSON.parse(body); } catch { return; }
    if (!o || typeof o !== 'object') return;
    const pico = (o as Record<string, unknown>).pico;
    if (typeof pico !== 'string' || !pico) return;
    const ext = (o as Record<string, unknown>).externalCustId;
    const externalCustId = typeof ext === 'string' ? ext : '';
    const csrf = token || pageToken();
    const key = JSON.stringify([pico, externalCustId, csrf]);
    if (key === last) return;
    last = key;
    window.postMessage({ source: tag, type: 'context', pico, externalCustId, csrf }, location.origin);
  };
  const open = proto.open;
  const setRequestHeader = proto.setRequestHeader;
  const send = proto.send;
  proto.open = function (this: object) {
    try { urls.set(this, String(arguments[1])); tokens.delete(this); } catch { /* the page's request goes on */ }
    return Reflect.apply(open, this, arguments);
  };
  proto.setRequestHeader = function (this: object) {
    try { if (String(arguments[0]).toLowerCase() === TOKEN && typeof arguments[1] === 'string') tokens.set(this, arguments[1]); } catch { /* as above */ }
    return Reflect.apply(setRequestHeader, this, arguments);
  };
  proto.send = function (this: object) {
    try { seen(urls.get(this), arguments[0], tokens.get(this) ?? ''); } catch { /* as above */ }
    return Reflect.apply(send, this, arguments);
  };
  const pageFetch = window.fetch;
  window.fetch = function (this: unknown) {
    try {
      const input = arguments[0] as unknown;
      const init = arguments[1] as { body?: unknown; headers?: unknown } | undefined;
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as { url?: string } | undefined)?.url;
      seen(url, init?.body, headerToken(init?.headers));
    } catch { /* as above */ }
    return Reflect.apply(pageFetch, this, arguments);
  } as unknown as typeof fetch;
}

export function injectPageReader(doc: Document = document): 'gm' | 'script' | 'failed' {
  const code = `(${pageReader.toString()})(${JSON.stringify(PAGE_TAG)});(${contextWatcher.toString()})(${JSON.stringify(PAGE_TAG)});`;
  try {
    if (typeof GM_addElement === 'function') { GM_addElement('script', { textContent: code }); return 'gm'; }
  } catch { /* fall back below */ }
  try {
    const s = doc.createElement('script');
    s.textContent = code;
    (doc.head ?? doc.documentElement).appendChild(s);
    s.remove();
    return 'script';
  } catch {
    return 'failed';
  }
}

/** ask the page reader for a copy now (a sync the viewer asked for) */
export const askGrid = (): void => window.postMessage({ source: `${PAGE_TAG}-ask` }, location.origin);
