/// <reference lib="esnext" />
// The Defunds page (plan etf-look-through, owner 2026-12-22): the funds of the shown accounts expanded into the
// securities they hold, from the holdings the ETF brands publish. Which rows are one security is the matching of the ETFs
// hub (app/security-keys.ts, a copy); the directly held stocks go through it together with the holdings rows. Added here:
// what a row is (security, cash, other), the joins below, the dollars and what stays unexpanded. Weights are used as
// published, never rescaled; what is not identified stays an amount of its own. No DOM, no fetch
import type { Position } from '../../shared/model';
import type { ListRules } from '../../shared/choice-filter';
import { rangeTickers } from '../../shared/price-ranges';
import { securityKind, type Slice } from './derive';
import { OTHER_ISSUE, SECURITY_ID_COLUMNS, cleanKeyPart, firstCell, identifierKeys, isDebtRow, isSameCompanyName, numberOrNull, securityKeys, securityNameKey } from './security-keys';

export type HoldingClass = 'security' | 'cash' | 'other';
type Cells = Record<string, unknown>;
/** one holdings row: the hub's position (name, identifier, weight, cells) and what accounts adds. `ticker` is a US-shaped one or '' */
export interface HoldingRow { name: string; identifier: string; weight: number | null; cells: Cells; ticker: string; hadTicker: boolean; cusip: string; cls: HoldingClass }
export type FundStatus = 'ok' | 'no-brand' | 'no-holdings' | 'failed';
export interface LookFund { symbol: string; status: FundStatus; asOf: string; rows: HoldingRow[] }
export interface LookPosition { symbol: string; name: string; cusip: string; value: number; kind: 'stock' | 'fund' | 'cash' }
export interface LookInput { positions: LookPosition[]; funds: Record<string, LookFund>; /** Stocks app sector by ticker */ sectors: Record<string, string>; fundTickers: ReadonlySet<string> }
export interface CompanyVia { fund: string; weight: number; value: number }
export interface Company {
  key: string; tickers: string[]; name: string; sector: string; direct: number; through: number; total: number; pct: number; via: CompanyVia[];
  isFund: boolean; /** some of its rows share no identifier with the others */ joinedByTicker: boolean; /** no row has an identifier, nothing to join */ byTickerOnly: boolean;
  /** distinct CUSIPs of one issuer */ classes: number; debt: boolean;
  /** the symbols of its direct positions */ held: string[]; /** a brand publishes one of its rows as a share */ share: boolean;
}
export interface FundLine { symbol: string; status: FundStatus; value: number; asOf: string; rows: number; identifiedPct: number | null; weightSum: number | null; rest: number }
export interface Overlap { a: string; b: string; common: number; pct: number }
export interface LookResult { total: number; direct: number; through: number; rest: number; notCovered: number; cash: number; fundsValue: number; expandedValue: number; tickerJoins: number; companies: Company[]; funds: FundLine[]; overlap: Overlap[] }

// the column lists of the hub's sheetPositions (src/main.tsx, faaf77c)
const WEIGHT_COLUMNS = ['Weight', 'Weight (%)', 'Market Weight', 'Market Value Percentage'];
const NAME_COLUMNS = ['Name', 'Security Name', 'Description'];
const IDENTIFIER_COLUMNS = ['Identifier', 'CUSIP', 'ISIN', 'SEDOL', 'Security ID'];
const CLASS_COLUMNS = ['Asset Category', 'Asset Class', 'Type', 'Sector'];
/** the cells the matching reads: all that is kept of a row */
const KEPT_CELLS = SECURITY_ID_COLUMNS.concat(['Ticker', 'Symbol'], NAME_COLUMNS, ['Asset Class', 'Asset Category', 'Security Type', 'Type', 'Coupon', 'Coupon (%)', 'Maturity', 'Maturity Date', 'Exchange']);

const CASH_CLASS = /\b(cash|money market|stif|currency|currencies|receivables?|payables?)\b/i;
const CASH_NAME = /^cash\b|\bcash$|\bmoney market\b|\bpayables?\b|\breceivables?\b|^(u\.?s\.? dollars?|usd)\b/i;
/** the cash line of Vanguard, whose ticker is USD */
const DOLLARS = /^u\.?s\.? dollars?$/i;
const DERIVATIVE = /\b(futures?|swaps?|options?|forwards?)\b/i;
const SHARE_CLASS = /\b(equity|common stock|reit)\b/i;
/** the SEC's N-PORT codes some brands publish as the class: short-term vehicles and repos, then the kinds of derivatives */
const NPORT_CASH = /^(STIV|RA)$/;
const NPORT_DERIVATIVE = /^D(CO|CR|E|FE|IR|O)$/;
/** contracts by the ticker or the name, for the brands without a class: 1111-TRS-01, DEMO SWAP NBC, 2027-01-15 Demo C 500, DEMO 03/31/27 C10.07 FLX, DEMO FUT DEC26 */
const SWAP_TEXT = /\b(swap|trs)\b/i;
const CONTRACT_NAME = /^\d{4}-\d{2}-\d{2} |\b[CP] ?\d[\d,]*(\.\d+)?( FLX)?$|\b\d[\d,.]* [CP]$|\bfut\b/i;
/** the exchanges of the feeds that list US tickers; any other makes the ticker a foreign one (III in London is not III in New York) */
const US_EXCHANGE = /^(nyse|nasdaq|nyse mkt llc|nyse arca|cboe bzx|opq|non-nms\b.*|no market\b.*)$/i;

/** a ticker in the spelling of the Stocks app (BBB-B) when it has the shape of a US one, else '' */
export function usTicker(raw: string): string {
  const s = cleanKeyPart(raw);
  if (/^[A-Z]{1,5}$/.test(s)) return s;
  const m = /^([A-Z]{1,5})[-./ ]([A-Z])$/.exec(s);
  return m ? `${m[1]}-${m[2]}` : '';
}

/** the CUSIP a row publishes in any identifier column, by the hub's reading of it (a US ISIN holds one), else '' */
export function rowCusip(cells: Cells): string {
  for (const column of SECURITY_ID_COLUMNS) {
    const key = identifierKeys(cleanKeyPart(cells[column])).find((k) => k.charAt(0) === 'C');
    if (key) return key.slice(2);
  }
  return '';
}

/** a row from its cells; the cache keeps only the cells, the weight and the class and builds the rest again */
export function holdingRow(cells: Cells, weight: number | null, cls: HoldingClass): HoldingRow {
  const identifier = String(firstCell(cells, IDENTIFIER_COLUMNS)).trim();
  const exchange = cleanKeyPart(cells.Exchange);
  const raw = String(cells.Ticker ?? '');
  return {
    name: String(firstCell(cells, NAME_COLUMNS)).trim(), identifier: cleanKeyPart(identifier) ? identifier : '', weight, cells,
    ticker: exchange && !US_EXCHANGE.test(exchange) ? '' : usTicker(raw), hadTicker: cleanKeyPart(raw) !== '', cusip: rowCusip(cells), cls,
  };
}

/** the brand publishes the class of the row as a share */
const isShareRow = (cells: Cells): boolean => cleanKeyPart(cells['Asset Category']) === 'EC' || SHARE_CLASS.test(CLASS_COLUMNS.map((c) => cleanKeyPart(cells[c])).join(' '));

function classOf(all: Cells, weight: number | null): HoldingClass {
  const text = CLASS_COLUMNS.map((c) => cleanKeyPart(all[c])).join(' ').trim();
  const name = String(firstCell(all, NAME_COLUMNS));
  const ticker = cleanKeyPart(all.Ticker);
  const code = cleanKeyPart(all['Asset Category']);
  // a word of the name counts only without a ticker (cash) or a US one (contracts): companies are called Cash Converters and Forward Air
  const named = ticker ? '' : name;
  const contract = usTicker(ticker) ? '' : name;
  if (DERIVATIVE.test(text) || NPORT_DERIVATIVE.test(code) || SWAP_TEXT.test(`${ticker} ${name}`) || CONTRACT_NAME.test(contract) || DERIVATIVE.test(contract)) return 'other';
  if (CASH_CLASS.test(text) || NPORT_CASH.test(code) || CASH_NAME.test(named) || DOLLARS.test(name) || /\brepo\b/i.test(contract)) return 'cash';
  if (weight === null || weight <= 0) return 'other';
  // iShares publishes neither for the foreign shares of a fund: the class says it is a share, the hub matches it by its name
  const share = !!cleanKeyPart(name) && (SHARE_CLASS.test(text) || code === 'EC');
  // an internal code (Vanguard: MKTLIQ, SLBBH1142) with no class and no ticker says nothing about what it is
  const known = SECURITY_ID_COLUMNS.some((c) => { const id = cleanKeyPart(all[c]); return !!id && (identifierKeys(id).length > 0 || text !== ''); });
  return ticker || known || share ? 'security' : 'other';
}

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const headersOf = (json: unknown): string[] | null => (isObject(json) && Array.isArray(json.headers) && Array.isArray(json.rows) ? json.headers.map(String) : null);
const hasOne = (headers: string[], names: string[]): boolean => names.some((n) => headers.indexOf(n) >= 0);

/** a readable holdings page whose brand publishes no weights: nothing can be expanded from it */
export function hasNoWeights(json: unknown): boolean {
  const headers = headersOf(json);
  return !!headers && !hasOne(headers, WEIGHT_COLUMNS);
}

/** one published page of holdings (rows as objects or as arrays in header order); null for anything else, or without names or weights */
export function parseHoldingsPage(json: unknown): { totalRows: number | null; rows: HoldingRow[] } | null {
  const headers = headersOf(json);
  if (!headers || !hasOne(headers, WEIGHT_COLUMNS) || !hasOne(headers, NAME_COLUMNS)) return null;
  const page = json as { rows: unknown[]; totalRows?: unknown };
  const rows: HoldingRow[] = [];
  for (const raw of page.rows) {
    if (!isObject(raw) && !Array.isArray(raw)) return null;
    const all: Cells = {};
    headers.forEach((h, i) => { if (h) all[h] = (Array.isArray(raw) ? raw[i] : raw[h]) ?? ''; });
    const cells: Cells = {};
    KEPT_CELLS.forEach((c) => { if (cleanKeyPart(all[c])) cells[c] = String(all[c]); });
    const weight = numberOrNull(firstCell(all, WEIGHT_COLUMNS));
    rows.push(holdingRow(cells, weight, classOf(all, weight)));
  }
  return { totalRows: typeof page.totalRows === 'number' ? page.totalRows : null, rows };
}

/** the page files of a fund's meta.json and the date of its holdings (as the brand writes it); null when it publishes none */
export function parseHoldingsMeta(json: unknown): { pages: string[]; asOf: string } | null {
  const holdings = isObject(json) ? json.holdings : null;
  if (!isObject(holdings) || !Array.isArray(holdings.pages)) return null;
  const pages: string[] = [];
  holdings.pages.forEach((p) => { const m = typeof p === 'string' ? /^(?:\.\/)?holdings\/(\d{3,}\.json)$/.exec(p) : null; if (m) pages.push(m[1]!); });
  return pages.length ? { pages, asOf: typeof holdings.asOfDate === 'string' ? holdings.asOfDate : '' } : null;
}

/** true when the fund writes US tickers: at least 9 of 10 have the shape. Another fund's ROP may be Roche, not Roper */
export function tickersTrusted(rows: readonly HoldingRow[]): boolean {
  const had = rows.filter((r) => r.hadTicker);
  return had.length > 0 && had.filter((r) => r.ticker).length >= had.length * 0.9;
}

/** what the accounts hold, one entry a symbol; pending lines and positions without a value are left out */
export function lookPositions(ps: readonly Position[]): LookPosition[] {
  const by = new Map<string, LookPosition>();
  ps.forEach((p) => {
    const value = p.currentValue ?? 0;
    if (p.kind === 'pending' || !(value > 0)) return;
    const kind = p.kind === 'core' ? 'cash' : securityKind(p);
    const id = `${kind}:${p.symbol}`;
    const cusip = rowCusip({ CUSIP: p.cusip });
    const have = by.get(id);
    if (have) { have.value += value; have.cusip = have.cusip || cusip; } else by.set(id, { symbol: p.symbol, name: p.description, cusip, value, kind });
  });
  return Array.from(by.values());
}

/** a row of the matching: of a fund, or (`fund` null) a stock held directly */
interface Item { fund: string | null; position: LookPosition | null; cells: Cells; name: string; ticker: string; spellings: string[]; cusip: string; weight: number; identified: boolean; debt: boolean }
/** the rows of one security, later of one issuer */
interface Group { items: Item[]; joins: number }

const cusipsOf = (g: Group): string[] => Array.from(new Set(g.items.map((i) => i.cusip).filter(Boolean)));
const idsOf = (i: Item): string[] => SECURITY_ID_COLUMNS.reduce<string[]>((all, c) => all.concat(identifierKeys(cleanKeyPart(i.cells[c]))), []);

/** how many rows of a security share no identifier with the rest of it: the hub (or the join below) put them there by ticker and name */
function joinedRows(items: Item[]): number {
  const ids = items.map(idsOf);
  let anchor = items.findIndex((i) => !!i.cusip);
  if (anchor < 0) anchor = ids.findIndex((x) => x.length > 0);
  if (anchor < 0) return 0;
  const known = new Set(ids[anchor]);
  const linked = items.map((_, i) => i === anchor);
  for (let grew = true; grew;) {
    grew = false;
    ids.forEach((x, i) => { if (!linked[i] && x.some((k) => known.has(k))) { linked[i] = true; x.forEach((k) => known.add(k)); grew = true; } });
  }
  return items.filter((it, i) => !linked[i] && it.fund !== null).length;
}

/**
 * The groups without a CUSIP that belong to one with it: the hub keeps a FIGI or SEDOL group apart from a CUSIP one when the
 * two brands spell the name differently (ELI LILLY, Eli Lilly and Co). Joined when the ticker goes with exactly one CUSIP of
 * all rows and the names are two spellings of one by the hub's own test; never another issue (a preferred), never a debt
 * row, never by the ticker alone (two companies of one ticker exist)
 */
function joinWithoutCusip(groups: Group[]): Group[] {
  const byTicker = new Map<string, Set<Group>>();
  const cusips = new Map<string, Set<string>>();
  groups.forEach((g) => g.items.forEach((i) => {
    if (!i.cusip || i.debt) return;
    i.spellings.forEach((s) => {
      byTicker.set(s, (byTicker.get(s) ?? new Set<Group>()).add(g));
      cusips.set(s, (cusips.get(s) ?? new Set<string>()).add(i.cusip));
    });
  }));
  return groups.filter((g) => {
    if (cusipsOf(g).length || g.items.some((i) => i.debt || OTHER_ISSUE.test(i.name))) return true;
    const tickers = Array.from(new Set(g.items.map((i) => i.ticker)));
    const ticker = tickers.length === 1 ? tickers[0]! : '';
    const target = ticker && cusips.get(ticker)?.size === 1 ? Array.from(byTicker.get(ticker)!)[0]! : null;
    const same = target?.items.some((t) => !OTHER_ISSUE.test(t.name) && g.items.some((i) => isSameCompanyName(securityNameKey(t.name), securityNameKey(i.name))));
    if (!target || !same) return true;
    target.items = target.items.concat(g.items);
    return false;
  });
}

/** the securities of one issuer (the first six characters of the CUSIP) as one; a fund is never merged: one sponsor issues many */
function joinIssuers(groups: Group[], fundTickers: ReadonlySet<string>): Group[] {
  const byIssuer = new Map<string, Group>();
  return groups.filter((g) => {
    const cusips = cusipsOf(g);
    if (!cusips.length || g.items.some((i) => fundTickers.has(i.ticker))) return true;
    const issuers = Array.from(new Set(cusips.map((c) => c.slice(0, 6))));
    const into = issuers.map((i) => byIssuer.get(i)).find((x) => !!x);
    issuers.forEach((i) => { if (!byIssuer.has(i)) byIssuer.set(i, into ?? g); });
    if (!into) return true;
    into.items = into.items.concat(g.items);
    into.joins += g.joins;
    return false;
  });
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function lookThrough({ positions, funds, sectors, fundTickers }: LookInput): LookResult {
  const valueOf = (kind: LookPosition['kind']): number => sum(positions.filter((p) => p.kind === kind).map((p) => p.value));
  const total = sum(positions.map((p) => p.value));
  const lines: FundLine[] = [];
  const items: Item[] = [];
  const fundValue = new Map<string, number>();
  positions.filter((p) => p.kind === 'stock').forEach((p) => {
    const spellings = Array.from(new Set(rangeTickers(p.symbol).map(usTicker).filter(Boolean)));
    items.push({ fund: null, position: p, cells: { Ticker: p.symbol, Name: p.name, CUSIP: p.cusip }, name: p.name, ticker: usTicker(p.symbol), spellings, cusip: p.cusip, weight: 0, identified: !!p.cusip, debt: false });
  });
  positions.filter((p) => p.kind === 'fund').forEach((p) => {
    const f = funds[p.symbol];
    if (!f || f.status !== 'ok') {
      lines.push({ symbol: p.symbol, status: f?.status ?? 'failed', value: p.value, asOf: f?.asOf ?? '', rows: 0, identifiedPct: null, weightSum: null, rest: 0 });
      return;
    }
    const secs = f.rows.filter((r) => r.cls === 'security');
    const trusted = tickersTrusted(f.rows);
    const identifiedPct = sum(secs.map((r) => r.weight ?? 0));
    fundValue.set(p.symbol, p.value);
    lines.push({ symbol: p.symbol, status: 'ok', value: p.value, asOf: f.asOf, rows: f.rows.length, identifiedPct, weightSum: sum(f.rows.map((r) => r.weight ?? 0)), rest: p.value - (p.value * identifiedPct) / 100 });
    secs.forEach((r) => {
      // a ticker of a fund with foreign ones is believed only next to a US or Canadian CUSIP (they start with a digit)
      // and never on a debt row: brands put the issuer's there, Vanguard writes T on Treasuries
      const debt = isDebtRow(r.cells);
      const ticker = !debt && (trusted || /^\d/.test(r.cusip)) ? r.ticker : '';
      items.push({ fund: p.symbol, position: null, cells: r.cells, name: r.name, ticker, spellings: ticker ? [ticker] : [], cusip: r.cusip, weight: r.weight ?? 0, identified: !!r.identifier, debt });
    });
  });

  const byKey = new Map<string, Group>();
  const keyOf = new Map<Item, string>();
  securityKeys(items.map((i) => i.cells)).forEach((k, n) => {
    const item = items[n]!;
    keyOf.set(item, k.key);
    const g = byKey.get(k.key);
    if (g) g.items.push(item); else byKey.set(k.key, { items: [item], joins: 0 });
  });
  const securities = joinWithoutCusip(Array.from(byKey.values()));
  securities.forEach((g) => { g.joins = joinedRows(g.items); });
  const tickerJoins = sum(securities.map((g) => g.joins));

  const companies = joinIssuers(securities, fundTickers).map((g): Company => {
    const weights = new Map<string, number>();
    g.items.forEach((i) => { if (i.fund !== null) weights.set(i.fund, (weights.get(i.fund) ?? 0) + i.weight); });
    const via = Array.from(weights.keys()).sort(byText).map((fund): CompanyVia => { const weight = weights.get(fund)!; return { fund, weight, value: (fundValue.get(fund)! * weight) / 100 }; });
    const direct = sum(g.items.map((i) => i.position?.value ?? 0));
    const through = sum(via.map((v) => v.value));
    // the spelling the Stocks app knows (BRKB -> BRK-B), else the one Fidelity shows
    const tickers = Array.from(new Set(g.items.map((i) => i.spellings.find((s) => !!sectors[s]) ?? (i.ticker || i.position?.symbol || '')).filter(Boolean))).sort(byText);
    const inFunds = g.items.filter((i) => i.fund !== null);
    const top = inFunds.reduce<Item | null>((a, b) => (!a || b.weight > a.weight ? b : a), null);
    return {
      key: keyOf.get(g.items[0]!)!, tickers, name: top?.name || g.items[0]!.name, sector: tickers.map((s) => sectors[s]).find((s) => !!s) ?? '',
      direct, through, total: direct + through, pct: total ? ((direct + through) / total) * 100 : 0, via,
      isFund: tickers.some((s) => fundTickers.has(s)), joinedByTicker: g.joins > 0, byTickerOnly: inFunds.length > 0 && !g.items.some((i) => i.identified),
      classes: cusipsOf(g).length, debt: g.items.some((i) => i.debt),
      held: g.items.reduce<string[]>((all, i) => (i.position ? all.concat(i.position.symbol) : all), []), share: g.items.some((i) => i.fund !== null && isShareRow(i.cells)),
    };
  }).sort((a, b) => b.total - a.total || byText(a.key, b.key));

  const pairs = new Map<string, Overlap>();
  companies.forEach((c) => c.via.forEach((x, i) => c.via.slice(i + 1).forEach((y) => {
    const id = `${x.fund} ${y.fund}`;
    const o = pairs.get(id) ?? { a: x.fund, b: y.fund, common: 0, pct: 0 };
    o.common += 1;
    o.pct += Math.min(x.weight, y.weight);
    pairs.set(id, o);
  })));
  const ok = lines.filter((l) => l.status === 'ok');
  return {
    total, direct: valueOf('stock'), through: sum(companies.map((c) => c.through)), rest: sum(ok.map((l) => l.rest)), notCovered: sum(lines.filter((l) => l.status !== 'ok').map((l) => l.value)),
    cash: valueOf('cash'), fundsValue: valueOf('fund'), expandedValue: sum(ok.map((l) => l.value)), tickerJoins, companies,
    funds: lines.sort((a, b) => b.value - a.value || byText(a.symbol, b.symbol)),
    overlap: Array.from(pairs.values()).sort((a, b) => b.pct - a.pct || byText(a.a, b.a) || byText(a.b, b.b)),
  };
}

/** some fund money is in no company (half a cent and up): the shares are a lower bound */
export const isLeft = (r: LookResult): boolean => Math.abs(r.rest) >= 0.005 || r.notCovered >= 0.005;

/** the funds chosen on the Companies card, kept as "FNDA,FNDB"; ones the shown accounts have no more are ignored */
const pickList = (text: string): string[] => text.split(',').filter(Boolean);
export const fundRules = (funds: readonly string[]): ListRules => ({
  picked: (text) => funds.filter((f) => pickList(text).indexOf(f) >= 0),
  toggle: (text, f) => { const on = pickList(text); return (on.indexOf(f) >= 0 ? on.filter((x) => x !== f) : on.concat(f)).join(','); },
  all: () => funds.join(','), none: () => '',
});
/** the companies at least one of the chosen funds holds; nothing chosen: all of them */
export const inFunds = (companies: Company[], picks: readonly string[]): Company[] => (picks.length ? companies.filter((c) => c.via.some((v) => picks.indexOf(v.fund) >= 0)) : companies);
export const heldBy = (c: Company, picks: readonly string[]): string => c.via.map((v) => v.fund).filter((f) => picks.indexOf(f) >= 0).join(', ');

/** the slices of the sectors card: looked through the funds, or as the accounts hold it (the funds one slice) */
export function lookSlices(r: LookResult, names: { none: string; rest: string; notCovered: string; cash: string; funds: string }, through: boolean): Slice[] {
  const by = new Map<string, number>();
  r.companies.forEach((c) => by.set(c.sector, (by.get(c.sector) ?? 0) + (through ? c.total : c.direct)));
  const slice = (name: string, value: number): Slice => ({ name, value, pct: r.total ? (value / r.total) * 100 : 0 });
  const sectors = Array.from(by.entries()).filter(([name]) => name !== '').map(([name, value]) => slice(name, value)).sort((a, b) => b.value - a.value || byText(a.name, b.name));
  const rest = through ? [slice(names.rest, r.rest), slice(names.notCovered, r.notCovered)] : [slice(names.funds, r.fundsValue)];
  return sectors.concat([slice(names.none, by.get('') ?? 0)], rest, [slice(names.cash, r.cash)]).filter((s) => Math.abs(s.value) >= 0.005);
}
