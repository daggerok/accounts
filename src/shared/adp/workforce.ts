/// <reference lib="esnext" />
// ADP Workforce Now pay statements and W-2 list (owner 2026-12-05: the Taxes page needs the real wages, the pre-tax
// 401(k) and the other pre-tax money; the pay statements have them). READ ONLY: three GET shapes of the page's own
// API, nothing else is asked (`workforceAllowed`). Per calendar year the newest statement is read: its YTD amounts are
// the year so far. What is kept: wages, each tax, the pre-tax 401(k), the Roth, the other pre-tax money, the pay dates;
// per W-2 its year, form, jurisdiction and summary amount. Never kept: Banking lines, pay distributions, direct
// deposits, account numbers, the employer, any id. Pure: the fetch comes from the caller (userscript/workforce-sync.ts)
import type { WorkforceNews } from '../notice-words';

/** the API's root as the page calls it; the worker id and the statement ids are personal, never written anywhere */
export const WORKFORCE_API = 'https://my.adp.com/myadp_prefix';
const WORKER = `${WORKFORCE_API}/payroll/v1/workers/`;
const SEGMENT = '[^/?#\\s]+';
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// the three reads, exactly (owner 2026-12-05): the list of the last 160 pay dates, one statement, the tax statements
const ALLOWED = [
  new RegExp(`^${escape(WORKER)}${SEGMENT}/pay-statements\\?adjustments=yes&numberoflastpaydates=160$`),
  new RegExp(`^${escape(WORKER)}${SEGMENT}/pay-statements/${SEGMENT}$`),
  new RegExp(`^${escape(WORKER)}${SEGMENT}/tax-statements$`),
];
/** one of the three read shapes; anything else is refused before a request goes out */
// a dot segment ("/../") would let the browser resolve the address elsewhere: never allowed
const DOTS = /\/\.\.?(?:[/?#]|$)/;
export const workforceAllowed = (url: string): boolean => !DOTS.test(url) && ALLOWED.some((re) => re.test(url));

export const payListUrl = (worker: string): string => `${WORKER}${encodeURIComponent(worker)}/pay-statements?adjustments=yes&numberoflastpaydates=160`;
export const taxStatementsUrl = (worker: string): string => `${WORKER}${encodeURIComponent(worker)}/tax-statements`;
/** a statement's address from its payDetailUri.href ("/payroll/v1/workers/<id>/pay-statements/<sid>"); null for another path */
export const statementUrl = (href: string): string | null => (!DOTS.test(href) && /^\/payroll\/v1\/workers\/[^/?#\s]+\/pay-statements\/[^/?#\s]+$/.test(href) ? `${WORKFORCE_API}${href}` : null);

/** the session is gone (401, 403, a sign-in page instead of JSON): a load of the page signs in again */
export class WorkforceSignedOut extends Error { constructor() { super('the ADP Workforce session ended: open Workforce again'); } }

/** one line of the pay statements list */
export interface PayListItem { payDate: string; href: string; adjustment: boolean }

/** one calendar year as its newest statement tells it (YTD amounts) */
export interface PayYear {
  year: string;
  lastPayDate: string; // the newest pay date of the year in the list
  payDates: number; // how many different pay dates the year has
  readPayDate: string; // the pay date of the statement whose YTD amounts these are
  wages: number; // grossPayYTDAmount
  federalTax: number;
  socialSecurityTax: number;
  medicareTax: number;
  stateTax: number;
  stateDisabilityTax: number;
  familyLeaveTax: number;
  stateUnemploymentTax: number;
  otherTaxes: number; // the taxes none of the columns above names
  taxes: Record<string, number>; // every tax line by its name, trimmed
  pretax401k: number; // Retirement with preTaxIndicator
  roth401k: number; // Retirement named Roth (after tax)
  otherPretax: number; // Benefits with preTaxIndicator (medical, dental, vision, ...)
  asOf: string; // when the script read it
}

/** one W-2 (or another tax form) of the list */
export interface W2 { year: string; form: string; jurisdiction: string; amount: number; label: string; asOf: string }

export interface WorkforceStore { version: 1; at: string; years: PayYear[]; w2: W2[] }

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Obj => !!x) : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const cents = (x: number): number => Math.round(x * 100) / 100;
/** an amount object { amountValue } as a number; a missing or broken one is undefined */
export function amountOf(v: unknown): number | undefined {
  const a = obj(v);
  const raw = a ? a.amountValue : undefined;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw.replace(/,/g, '')) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

/** the list answer: each statement's pay date and address, newest first as ADP sends it; a list that is no list throws */
export function parsePayList(json: unknown): PayListItem[] {
  const root = obj(json);
  if (!root || !Array.isArray(root.payStatements)) throw new Error('ADP Workforce changed: the pay statements answer has no payStatements list');
  const out: PayListItem[] = [];
  list(root.payStatements).forEach((s) => {
    const payDate = text(s.payDate).slice(0, 10);
    const href = text(obj(s.payDetailUri)?.href);
    if (DAY.test(payDate) && statementUrl(href)) out.push({ payDate, href, adjustment: s.payAdjustmentIndicator === true });
  });
  return out;
}

/**
 * The statements to read: the newest of each calendar year (its YTD amounts are the year so far). The newest year is
 * read every time; an earlier year only when it was never read or its newest pay date changed (an adjustment). Two
 * statements of the same newest day: the one ADP lists first
 */
export function statementsToRead(items: readonly PayListItem[], kept: readonly PayYear[] = []): PayListItem[] {
  const newest = new Map<string, PayListItem>();
  items.forEach((s) => {
    const y = s.payDate.slice(0, 4);
    const cur = newest.get(y);
    if (!cur || s.payDate > cur.payDate) newest.set(y, s);
  });
  const years = Array.from(newest.keys()).sort().reverse();
  return years.filter((y, i) => i === 0 || kept.find((k) => k.year === y)?.readPayDate !== newest.get(y)!.payDate).map((y) => newest.get(y)!);
}

/** the different pay dates of each year and the newest one */
export function payDatesByYear(items: readonly PayListItem[]): Record<string, { count: number; last: string }> {
  const days: Record<string, Set<string>> = {};
  items.forEach((s) => { const y = s.payDate.slice(0, 4); (days[y] = days[y] ?? new Set()).add(s.payDate); });
  const out: Record<string, { count: number; last: string }> = {};
  Object.keys(days).forEach((y) => { const all = Array.from(days[y]!).sort(); out[y] = { count: all.length, last: all[all.length - 1]! }; });
  return out;
}

// the columns of the main taxes, by the words of their names (state names differ: "NJ State Income Tax"); the first that
// matches wins, a name none matches goes to otherTaxes (the viewer's pay card names the ADP lines of each column with it)
export const TAX_COLUMNS: ReadonlyArray<[keyof PayYear, RegExp]> = [
  ['federalTax', /federal income/i],
  ['socialSecurityTax', /social security/i],
  ['medicareTax', /medicare/i],
  ['stateDisabilityTax', /\bSDI\b|disability/i],
  ['familyLeaveTax', /family leave|\bFLI\b/i],
  ['stateUnemploymentTax', /\bSUI\b|unemployment/i],
  ['stateTax', /state income/i],
];

/** the parts of one statement this app keeps: the YTD amounts by kind; Banking and Other lines are left out */
export interface StatementYtd { payDate: string; wages: number; taxes: Record<string, number>; pretax401k: number; roth401k: number; otherPretax: number }
export function parseStatement(json: unknown): StatementYtd {
  const s = obj(obj(json)?.payStatement);
  if (!s) throw new Error('ADP Workforce changed: the statement answer has no payStatement');
  const payDate = text(s.payDate).slice(0, 10);
  const wages = amountOf(s.grossPayYTDAmount);
  if (!DAY.test(payDate) || wages === undefined) throw new Error('ADP Workforce changed: the statement has no pay date or gross pay YTD');
  const out: StatementYtd = { payDate, wages: cents(wages), taxes: {}, pretax401k: 0, roth401k: 0, otherPretax: 0 };
  list(s.deductions).forEach((d) => {
    const category = text(d.deductionCategoryCodeName);
    const name = text(d.CodeName ?? d.codeName);
    // deductions come negative on a statement: the size is what counts here
    const ytd = Math.abs(amountOf(d.deductionYTDAmount) ?? 0);
    if (!name || !ytd) return;
    const pretax = d.preTaxIndicator === true;
    if (/^taxes$/i.test(category)) out.taxes[name] = cents((out.taxes[name] ?? 0) + ytd);
    else if (/^retirement$/i.test(category) && pretax) out.pretax401k = cents(out.pretax401k + ytd);
    else if (/^retirement$/i.test(category) && /roth/i.test(name)) out.roth401k = cents(out.roth401k + ytd);
    else if (/^benefits$/i.test(category) && pretax) out.otherPretax = cents(out.otherPretax + ytd);
    // Banking (checking, savings), Other (a reimbursement) and the rest are not kept
  });
  return out;
}

/** one year's row: the statement's YTD amounts, the taxes in their columns, the pay dates of the list */
export function payYear(st: StatementYtd, dates: { count: number; last: string } | undefined, asOf: string): PayYear {
  const year = st.payDate.slice(0, 4);
  const y: PayYear = { year, lastPayDate: dates?.last ?? st.payDate, payDates: dates?.count ?? 1, readPayDate: st.payDate, wages: st.wages, federalTax: 0, socialSecurityTax: 0, medicareTax: 0, stateTax: 0, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: { ...st.taxes }, pretax401k: st.pretax401k, roth401k: st.roth401k, otherPretax: st.otherPretax, asOf };
  Object.keys(st.taxes).forEach((name) => {
    const hit = TAX_COLUMNS.find(([, re]) => re.test(name));
    const k = (hit ? hit[0] : 'otherTaxes') as 'otherTaxes';
    y[k] = cents(y[k] + st.taxes[name]!);
  });
  return y;
}

/** the W-2 list: year, form, jurisdiction and the summary amount with its label; ids, addresses and the employer left out */
export function parseW2(json: unknown, asOf: string): W2[] {
  const root = obj(json);
  if (!root || !Array.isArray(root.workerTaxStatements)) throw new Error('ADP Workforce changed: the tax statements answer has no workerTaxStatements list');
  const out: W2[] = [];
  list(root.workerTaxStatements).forEach((s) => {
    const year = text(obj(s.statementYear)?.year);
    const amount = amountOf(s.summaryAmount);
    if (!/^\d{4}$/.test(year)) return;
    const j = obj(s.jurisdiction);
    out.push({ year, form: text(obj(s.form)?.code) || 'W-2', jurisdiction: text(j?.labelName) || text(j?.code), amount: amount === undefined ? 0 : cents(amount), label: text(obj(s.summaryAmount)?.labelName), asOf });
  });
  return out.sort((a, b) => (a.year === b.year ? (a.jurisdiction < b.jurisdiction ? -1 : 1) : a.year < b.year ? 1 : -1));
}

/** one GET of an allowed address, its JSON back */
export type WorkforceGet = (url: string) => Promise<unknown>;

/**
 * The whole read: the list, the newest statement of each year that needs it (statementsToRead), the W-2 list. A kept
 * year that was not read again keeps its amounts with the list's pay dates. `seen` tells each step for the panel
 */
export async function readWorkforce(get: WorkforceGet, worker: string, kept: WorkforceStore | null, now: string, seen: (step: string) => void = () => {}): Promise<{ store: WorkforceStore; statements: number }> {
  if (!worker) throw new Error('the page gives no worker id yet');
  seen('pay statements list');
  const items = parsePayList(await get(payListUrl(worker)));
  const dates = payDatesByYear(items);
  const picks = statementsToRead(items, kept?.years ?? []);
  const fresh = new Map<string, PayYear>();
  for (const p of picks) {
    seen(`statement of ${p.payDate}`);
    const st = parseStatement(await get(statementUrl(p.href)!));
    fresh.set(st.payDate.slice(0, 4), payYear(st, dates[st.payDate.slice(0, 4)], now));
  }
  const years = Object.keys(dates).sort().reverse().map((y) => {
    const f = fresh.get(y);
    if (f) return f;
    const k = kept?.years.find((x) => x.year === y);
    return k ? { ...k, lastPayDate: dates[y]!.last, payDates: dates[y]!.count } : null;
  }).filter((y): y is PayYear => !!y);
  seen('tax statements');
  const w2 = parseW2(await get(taxStatementsUrl(worker)), now);
  return { store: { version: 1, at: now, years, w2 }, statements: picks.length };
}

/**
 * What a read brought against the kept copy (owner 2026-12-07: "if there are updates I want to see what was updated"):
 * the new pay dates and the newest of them, the W-2 forms not there before, the years whose amounts changed with no new
 * pay date (a correction). Nothing kept: everything read is new
 */
export function workforceNews(kept: WorkforceStore | null, now: WorkforceStore): WorkforceNews {
  const before = new Map((kept?.years ?? []).map((y) => [y.year, y] as const));
  const plain = ({ asOf: _asOf, ...y }: PayYear) => JSON.stringify(y);
  let payDates = 0;
  let lastPayDate = '';
  const years: string[] = [];
  now.years.forEach((y) => {
    const b = before.get(y.year);
    const more = y.payDates - (b?.payDates ?? 0);
    if (more > 0) { payDates += more; if (y.lastPayDate > lastPayDate) lastPayDate = y.lastPayDate; } else if (b && plain(b) !== plain(y)) years.push(y.year);
  });
  const key = (w: W2) => `${w.year}|${w.form}|${w.jurisdiction}|${w.label}`;
  const had = new Set((kept?.w2 ?? []).map(key));
  return { payDates, lastPayDate, w2: now.w2.filter((w) => !had.has(key(w))).length, years };
}

/** the same pay and W-2 numbers, whatever the read times */
export function sameWorkforce(a: WorkforceStore, b: WorkforceStore): boolean {
  const plain = (s: WorkforceStore) => JSON.stringify([s.years.map(({ asOf: _asOf, ...y }) => y), s.w2.map(({ asOf: _asOf, ...w }) => w)]);
  return plain(a) === plain(b);
}

/** the stored copy back: well formed or null */
export function parseWorkforceStore(raw: unknown): WorkforceStore | null {
  try {
    const s = obj(typeof raw === 'string' ? JSON.parse(raw) : raw);
    if (!s || s.version !== 1 || typeof s.at !== 'string' || !Array.isArray(s.years) || !Array.isArray(s.w2)) return null;
    return { version: 1, at: s.at, years: s.years.filter((y) => /^\d{4}$/.test(text(obj(y)?.year))) as PayYear[], w2: s.w2.filter((w) => /^\d{4}$/.test(text(obj(w)?.year))) as W2[] };
  } catch {
    return null;
  }
}

/** the store from the sheet's two tabs; null when the pay tab is empty */
export function workforceFromRows(pay: readonly PayYear[], w2: readonly W2[], at: string): WorkforceStore | null {
  const years = pay.filter((y) => /^\d{4}$/.test(y.year)).map((y) => ({ ...y, taxes: y.taxes ?? {} })).sort((a, b) => (a.year < b.year ? 1 : -1));
  if (!years.length) return null;
  return { version: 1, at, years, w2: w2.filter((w) => /^\d{4}$/.test(w.year)).slice() };
}

/** the pay of one tax year, or null */
export const payOfYear = (store: WorkforceStore | null, year: string): PayYear | null => store?.years.find((y) => y.year === year) ?? null;
