/// <reference lib="esnext" />
// ADP Workforce Now pay statements and W-2 list (owner 2026-12-05: the Taxes page needs the real wages, the pre-tax
// 401(k) and the other pre-tax money; the pay statements have them). READ ONLY: four GET shapes of the page's own
// API, nothing else is asked (`workforceAllowed`). Per calendar year the newest statement is read: its YTD amounts are
// the year so far; every statement ADP lists is read once, for the amounts of each paycheck, and so is its PDF, for the
// additional withholding alone (pay-slip.ts, owner 2026-12-26). What is kept:
// wages, each tax, the pre-tax 401(k), the Roth, the other pre-tax money, every deduction line by its name (benefits, a loan,
// a reimbursement), the pay dates; per statement its pay date, gross, pre-tax money, tax and deduction lines; per W-2 its
// year, form, jurisdiction and summary amount. Never kept: Banking lines, net pay, pay distributions, direct deposits,
// account numbers (a run of 4 digits or more in a name is cut), the employer, any id. Pure: the fetch comes from the caller (userscript/workforce-sync.ts)
import type { WorkforceNews } from '../notice-words';
import { SLIP_VERSION, parsePaySlip, type PaySlip } from './pay-slip';

/** the API's root as the page calls it; the worker id and the statement ids are personal, never written anywhere */
export const WORKFORCE_API = 'https://my.adp.com/myadp_prefix';
const WORKER = `${WORKFORCE_API}/payroll/v1/workers/`;
const SEGMENT = '[^/?#\\s]+';
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// the four reads, exactly: the list of the last 160 pay dates, one statement, the tax statements (owner 2026-12-05), and
// the PDF of one statement (owner 2026-12-26)
const IMAGE = new RegExp(`^${escape(WORKER)}${SEGMENT}/pay-statements/${SEGMENT}/images/${SEGMENT}$`);
const ALLOWED = [
  new RegExp(`^${escape(WORKER)}${SEGMENT}/pay-statements\\?adjustments=yes&numberoflastpaydates=160$`),
  new RegExp(`^${escape(WORKER)}${SEGMENT}/pay-statements/${SEGMENT}$`),
  new RegExp(`^${escape(WORKER)}${SEGMENT}/tax-statements$`),
  IMAGE,
];
/** one of the four read shapes; anything else is refused before a request goes out */
// a dot segment ("/../", also written "%2e") would let the browser resolve the address elsewhere: never allowed
const DOTS = /\/(?:\.|%2e){1,2}(?:[/?#]|$)/i;
export const workforceAllowed = (url: string): boolean => !DOTS.test(url) && ALLOWED.some((re) => re.test(url));
/** the address of a statement's PDF, the only one that answers no JSON */
export const isStatementPdf = (url: string): boolean => !DOTS.test(url) && IMAGE.test(url);

export const payListUrl = (worker: string): string => `${WORKER}${encodeURIComponent(worker)}/pay-statements?adjustments=yes&numberoflastpaydates=160`;
export const taxStatementsUrl = (worker: string): string => `${WORKER}${encodeURIComponent(worker)}/tax-statements`;
/** a statement's address from its payDetailUri.href ("/payroll/v1/workers/<id>/pay-statements/<sid>"); null for another path */
export const statementUrl = (href: string): string | null => (!DOTS.test(href) && /^\/payroll\/v1\/workers\/[^/?#\s]+\/pay-statements\/[^/?#\s]+$/.test(href) ? `${WORKFORCE_API}${href}` : null);

/** the address of a statement's PDF from its statementImageUri.href ("/payroll/v1/workers/<id>/pay-statements/<sid>/images/<iid>"); null for another path */
export const statementPdfUrl = (href: string): string | null => (href.startsWith('/') && isStatementPdf(`${WORKFORCE_API}${href}`) ? `${WORKFORCE_API}${href}` : null);

/** the session is gone (401, 403, a sign-in page instead of JSON): a load of the page signs in again */
export class WorkforceSignedOut extends Error { constructor() { super('the ADP Workforce session ended: open Workforce again'); } }

/** one line of the pay statements list */
interface PayListItem { payDate: string; href: string; adjustment: boolean; pdf?: string } // pdf: the address of its PDF, when ADP gives one

/** one deduction line: `amount` is what was taken, a negative one was given back */
export interface PayDeduction { category: string; name: string; pretax: boolean; amount: number }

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
  deductions?: PayDeduction[]; // every deduction line but the taxes, the 401(k) ones too; undefined: read by an older script
  asOf: string; // when the script read it
}

/** one W-2 (or another tax form) of the list */
export interface W2 { year: string; form: string; jurisdiction: string; amount: number; label: string; asOf: string }

/** one pay statement: the amounts of that paycheck alone, never its id, net pay or bank lines */
export interface PayStatement {
  payDate: string;
  order: number; // its place among the statements of the same day, 0 first as ADP lists them
  gross: number;
  pretax401k: number;
  otherPretax: number;
  taxes: Record<string, number>; // every tax line by its name
  deductions?: PayDeduction[]; // as in PayYear, of this paycheck
  // the additional income tax asked for on this paycheck, from its PDF, already inside the income tax lines of `taxes`;
  // null or left out: not read or not recognised, never the same as 0
  federalExtra?: number | null;
  stateExtra?: number | null;
  slipVersion?: number; // the SLIP_VERSION its PDF was read with; only in the script's own copy, like the next one
  slipTried?: string; // the day its PDF was last asked for and did not come
}

/** `statements`: left out until one is read (a store of an older script has none) */
export interface WorkforceStore { version: 1; at: string; years: PayYear[]; w2: W2[]; statements?: PayStatement[] }

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Obj => !!x) : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const cents = (x: number): number => Math.round(x * 100) / 100;
/** an amount object { amountValue } as a number; a missing or broken one is undefined */
function amountOf(v: unknown): number | undefined {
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
    const pdf = statementPdfUrl(text(obj(s.statementImageUri)?.href));
    if (DAY.test(payDate) && statementUrl(href)) out.push({ payDate, href, adjustment: s.payAdjustmentIndicator === true, ...(pdf ? { pdf } : {}) });
  });
  return out;
}

/**
 * The statements to read: the newest of each calendar year (its YTD amounts are the year so far). The newest year is
 * read every time; an earlier year only when it was never read, its newest pay date changed (an adjustment) or an older
 * script read it without its deduction lines. Two statements of the same newest day: the one ADP lists first
 */
export function statementsToRead(items: readonly PayListItem[], kept: readonly PayYear[] = []): PayListItem[] {
  const newest = new Map<string, PayListItem>();
  items.forEach((s) => {
    const y = s.payDate.slice(0, 4);
    const cur = newest.get(y);
    if (!cur || s.payDate > cur.payDate) newest.set(y, s);
  });
  const years = Array.from(newest.keys()).sort().reverse();
  return years.filter((y, i) => {
    const k = kept.find((x) => x.year === y);
    return i === 0 || k?.readPayDate !== newest.get(y)!.payDate || k.deductions === undefined;
  }).map((y) => newest.get(y)!);
}

/** the different pay dates of each year and the newest one */
export function payDatesByYear(items: readonly PayListItem[]): Record<string, { count: number; last: string }> {
  const days: Record<string, Set<string>> = {};
  items.forEach((s) => { const y = s.payDate.slice(0, 4); (days[y] = days[y] ?? new Set()).add(s.payDate); });
  const out: Record<string, { count: number; last: string }> = {};
  Object.keys(days).forEach((y) => { const all = Array.from(days[y]!).sort(); out[y] = { count: all.length, last: all[all.length - 1]! }; });
  return out;
}

/** a tax line of its own for an additional withholding ("Federal Addl Tax") */
export const EXTRA_NAME = /\b(addl|additional|extra)\b/i;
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
  // an additional withholding on a line of its own is income tax withheld too
  ['federalTax', /^(?=.*\bfed(eral)?\b)(?=.*\b(addl|additional|extra)\b)/i],
  ['stateTax', /^(?=.*\bstate\b)(?=.*\b(addl|additional|extra)\b)/i],
];

// the bank lines and the net pay are never kept
const NOT_KEPT = /^(banking|direct deposits?|net pay)$/i;
/** a name with no account number in it: a run of 4 digits or more is cut */
const safeName = (s: string): string => s.replace(/\d{4,}/g, '…').trim();
/** adds an amount to its line; the same category, name and kind are one line, and a line that comes to 0 is left out */
function addDeduction(lines: PayDeduction[], line: PayDeduction): void {
  if (line.amount === 0) return;
  const at = lines.findIndex((x) => x.category === line.category && x.name === line.name && x.pretax === line.pretax);
  if (at < 0) { lines.push(line); return; }
  const amount = cents(lines[at]!.amount + line.amount);
  if (amount === 0) lines.splice(at, 1); else lines[at] = { ...line, amount };
}

/**
 * The sign ADP gives money taken from you on this statement: 1 or -1. The year-to-date amounts and the ones of the paycheck
 * can differ in it (2026-12-24: every paycheck amount came with the other sign than its year), so each is found on its
 * own: the taxes of a year are always taken, and gross minus the lines of a paycheck is its net pay (read for this only,
 * never kept). Nothing to tell it by: taken money is negative
 */
function takenSigns(s: Obj): { ytd: number; per: number } {
  const lines = list(s.deductions).map((d) => ({ category: text(d.deductionCategoryCodeName), ytd: amountOf(d.deductionYTDAmount) ?? 0, per: amountOf(d.deductionAmount) ?? 0 })).filter((d) => !NOT_KEPT.test(d.category));
  const taxes = lines.filter((d) => /^taxes$/i.test(d.category)).reduce((sum, d) => sum + d.ytd, 0);
  const per = lines.reduce((sum, d) => sum + d.per, 0);
  const gross = amountOf(s.grossPayAmount);
  const net = amountOf(s.netPayAmount);
  const positive = gross !== undefined && net !== undefined && Math.abs(gross - per - net) < Math.abs(gross + per - net);
  return { ytd: taxes > 0 ? 1 : -1, per: positive ? 1 : -1 };
}

/** the amounts of one paycheck alone */
type PayPeriod = Pick<PayStatement, 'gross' | 'pretax401k' | 'otherPretax' | 'taxes'> & { deductions: PayDeduction[] };
/** the parts of one statement this app keeps: the YTD amounts by kind and those of its own `period`; Banking lines are left out */
interface StatementYtd { payDate: string; wages: number; taxes: Record<string, number>; pretax401k: number; roth401k: number; otherPretax: number; deductions: PayDeduction[]; period: PayPeriod }
export function parseStatement(json: unknown): StatementYtd {
  const s = obj(obj(json)?.payStatement);
  if (!s) throw new Error('ADP Workforce changed: the statement answer has no payStatement');
  const payDate = text(s.payDate).slice(0, 10);
  const wages = amountOf(s.grossPayYTDAmount);
  if (!DAY.test(payDate) || wages === undefined) throw new Error('ADP Workforce changed: the statement has no pay date or gross pay YTD');
  const period: PayPeriod = { gross: cents(amountOf(s.grossPayAmount) ?? 0), pretax401k: 0, otherPretax: 0, taxes: {}, deductions: [] };
  const out: StatementYtd = { payDate, wages: cents(wages), taxes: {}, pretax401k: 0, roth401k: 0, otherPretax: 0, deductions: [], period };
  const taken = takenSigns(s);
  list(s.deductions).forEach((d) => {
    const category = text(d.deductionCategoryCodeName);
    const name = text(d.CodeName ?? d.codeName);
    const rawYtd = amountOf(d.deductionYTDAmount) ?? 0;
    const ytd = Math.abs(rawYtd);
    // money given back on this paycheck (a correction) comes out negative; `0 +`: never -0
    const per = cents(0 + taken.per * (amountOf(d.deductionAmount) ?? 0));
    const pretax = d.preTaxIndicator === true;
    if (!/^taxes$/i.test(category) && !NOT_KEPT.test(category)) {
      // Benefits and Retirement as sizes, like the sums below; in any other category money paid to you (a
      // reimbursement) has the other sign than money taken
      const sized = /^(benefits|retirement)$/i.test(category);
      const line = { category: safeName(category), name: safeName(name) || safeName(category) || 'Unnamed', pretax };
      addDeduction(out.deductions, { ...line, amount: cents(sized ? ytd : 0 + taken.ytd * rawYtd) });
      addDeduction(period.deductions, { ...line, amount: per });
    }
    if (!name || !ytd) return;
    if (/^taxes$/i.test(category)) {
      out.taxes[name] = cents((out.taxes[name] ?? 0) + ytd);
      if (per !== 0) period.taxes[name] = cents((period.taxes[name] ?? 0) + per);
    } else if (/^retirement$/i.test(category) && pretax) {
      out.pretax401k = cents(out.pretax401k + ytd);
      period.pretax401k = cents(period.pretax401k + per);
    }
    else if (/^retirement$/i.test(category) && /roth/i.test(name)) out.roth401k = cents(out.roth401k + ytd);
    else if (/^benefits$/i.test(category) && pretax) {
      out.otherPretax = cents(out.otherPretax + ytd);
      period.otherPretax = cents(period.otherPretax + per);
    }
    // Banking (checking, savings) is not kept; the rest is only in the deduction lines
  });
  return out;
}

const TAX_KEYS = ['federalTax', 'socialSecurityTax', 'medicareTax', 'stateTax', 'stateDisabilityTax', 'familyLeaveTax', 'stateUnemploymentTax', 'otherTaxes'] as const;
/** the tax columns of a year summed from its tax lines (TAX_COLUMNS) */
export function taxColumns(taxes: Record<string, number>): Pick<PayYear, (typeof TAX_KEYS)[number]> {
  const out = { federalTax: 0, socialSecurityTax: 0, medicareTax: 0, stateTax: 0, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0 };
  Object.keys(taxes).forEach((name) => {
    const hit = TAX_COLUMNS.find(([, re]) => re.test(name));
    const k = (hit ? hit[0] : 'otherTaxes') as keyof typeof out;
    out[k] = cents(out[k] + taxes[name]!);
  });
  return out;
}
/** a kept year with its tax columns by today's TAX_COLUMNS (an older script knew fewer names); no tax lines kept: as it is */
export const recolumn = (y: PayYear): PayYear => (Object.keys(y.taxes ?? {}).length ? { ...y, ...taxColumns(y.taxes) } : y);

/** one year's row: the statement's YTD amounts, the taxes in their columns, the pay dates of the list */
export function payYear(st: StatementYtd, dates: { count: number; last: string } | undefined, asOf: string): PayYear {
  const year = st.payDate.slice(0, 4);
  return { year, lastPayDate: dates?.last ?? st.payDate, payDates: dates?.count ?? 1, readPayDate: st.payDate, wages: st.wages, ...taxColumns(st.taxes), taxes: { ...st.taxes }, pretax401k: st.pretax401k, roth401k: st.roth401k, otherPretax: st.otherPretax, deductions: st.deductions, asOf };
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
/** one GET of a statement's PDF, its bytes back */
export type WorkforcePdfGet = (url: string) => Promise<Uint8Array>;

/** at most this many statements and PDFs together in one run (one second each) */
export const STATEMENTS_PER_RUN = 30;
/** so many PDFs that did not come end the PDFs of a run: the site has a bad moment */
const PDF_FAILURES = 3;
/** every statement of the list, in its order; `order`: the place among those of the same day */
export function wantedStatements(items: readonly PayListItem[]): Array<PayListItem & { order: number }> {
  const seen: Record<string, number> = {};
  return items.map((s) => {
    const order = seen[s.payDate] ?? 0;
    seen[s.payDate] = order + 1;
    return { ...s, order };
  });
}

/**
 * The kept statements ADP's list no longer reaches (it lists only so many pay dates): those before its first day, and those
 * of that day it has fewer of. One inside the list that is gone was taken back by ADP
 */
function outOfReach(kept: readonly PayStatement[], items: readonly PayListItem[]): PayStatement[] {
  const first = items.reduce((day, s) => (!day || s.payDate < day ? s.payDate : day), '');
  const listed = items.filter((s) => s.payDate === first).length;
  return kept.filter((s) => !first || s.payDate < first || (s.payDate === first && s.order >= listed));
}

/** the parts of a kept paycheck its PDF gave, for the same paycheck read again */
function slipOf(s: PayStatement | undefined, gross: number): Pick<PayStatement, 'federalExtra' | 'stateExtra' | 'slipVersion' | 'slipTried'> {
  if (!s || s.gross !== gross) return {}; // another statement took its place among those of the day
  return {
    ...(s.federalExtra !== undefined ? { federalExtra: s.federalExtra } : {}), ...(s.stateExtra !== undefined ? { stateExtra: s.stateExtra } : {}),
    ...(s.slipVersion !== undefined ? { slipVersion: s.slipVersion } : {}), ...(s.slipTried !== undefined ? { slipTried: s.slipTried } : {}),
  };
}
/** is the PDF of a paycheck still to be read: never read, or not understood by an older script; one that did not come waits for another day */
const slipDue = (s: PayStatement, day: string): boolean =>
  s.slipTried !== day && (s.slipVersion === undefined || (s.slipVersion < SLIP_VERSION && (s.federalExtra === null || s.stateExtra === null)));

/**
 * The whole read: the list, the newest statement of each year that needs it (statementsToRead), the W-2 list, then every
 * listed statement not kept yet with its PDF (`pdf`; without it none is asked), the newest first, at most `cap` requests a
 * run: a kept one is never asked again unless an older script read it without its deduction lines (then its old row stays
 * until the new one is there), and one that fails ends the statements until the next run (the rest is read already). A PDF
 * that fails leaves the amounts of its paycheck and is asked again on another day. A kept year that was not read again
 * keeps its amounts with the list's pay dates, and one the list no longer reaches (ADP lists only so many statements)
 * stays as it is. `seen` tells each step for the panel
 */
export async function readWorkforce(get: WorkforceGet, worker: string, kept: WorkforceStore | null, now: string, seen: (step: string) => void = () => {}, cap = STATEMENTS_PER_RUN, pdf: WorkforcePdfGet | null = null): Promise<{ store: WorkforceStore; statements: number; pdfs: number }> {
  if (!worker) throw new Error('the page gives no worker id yet');
  seen('pay statements list');
  const items = parsePayList(await get(payListUrl(worker)));
  const dates = payDatesByYear(items);
  const picks = statementsToRead(items, kept?.years ?? []);
  const fresh = new Map<string, PayYear>();
  const read = new Map<string, StatementYtd>();
  let picked = 0;
  for (const p of picks) {
    seen(`statement of ${p.payDate}`);
    let st: StatementYtd;
    try { st = parseStatement(await get(statementUrl(p.href)!)); } catch (err) {
      // asked again only for the names of its deductions: the kept amounts stay, the next run tries again
      const k = kept?.years.find((y) => y.year === p.payDate.slice(0, 4));
      if (p !== picks[0] && k?.readPayDate === p.payDate && !(err instanceof WorkforceSignedOut)) continue;
      throw err;
    }
    picked += 1;
    read.set(p.href, st);
    fresh.set(st.payDate.slice(0, 4), payYear(st, dates[st.payDate.slice(0, 4)], now));
  }
  const listed = Object.keys(dates).sort();
  const years = Array.from(new Set(listed.concat((kept?.years ?? []).map((y) => y.year)))).sort().reverse().map((y) => {
    const f = fresh.get(y);
    const k = kept?.years.find((x) => x.year === y);
    const d = dates[y];
    if (!d) return k ? recolumn(k) : null;
    // the list may start in the middle of its oldest year: the pay dates counted before stay
    const payDates = listed.length > 1 && y === listed[0] ? Math.max(d.count, k?.payDates ?? 0) : d.count;
    if (f) return { ...f, payDates };
    return k ? { ...recolumn(k), lastPayDate: d.last, payDates } : null;
  }).filter((y): y is PayYear => !!y);
  seen('tax statements');
  const w2 = parseW2(await get(taxStatementsUrl(worker)), now);
  const had = new Map((kept?.statements ?? []).map((s) => [`${s.payDate}|${s.order}`, s] as const));
  const statements: PayStatement[] = [];
  const day = now.slice(0, 10);
  let extra = 0;
  let pdfs = 0; // asked, answered or not
  let failed = false;
  let pdfsLeft = pdf ? PDF_FAILURES : 0;
  /** the paycheck with the two numbers of its PDF, when that is due and the run has a request left */
  const withSlip = async (s: PayStatement, url: string | undefined): Promise<PayStatement> => {
    if (!pdf || !url || pdfsLeft <= 0 || extra + pdfs >= cap || !slipDue(s, day)) return s;
    seen(`PDF of ${s.payDate}`);
    pdfs += 1;
    const { slipTried: _slipTried, ...plain } = s;
    try {
      const slip: PaySlip = parsePaySlip(await pdf(url));
      return { ...plain, ...slip, slipVersion: SLIP_VERSION };
    } catch (err) {
      pdfsLeft = err instanceof WorkforceSignedOut ? 0 : pdfsLeft - 1;
      return { ...plain, slipTried: day };
    }
  };
  for (const p of wantedStatements(items)) {
    let st = read.get(p.href);
    const old = had.get(`${p.payDate}|${p.order}`);
    if (!st && old?.deductions) { statements.push(await withSlip(old, p.pdf)); continue; }
    if (!st && !failed && extra + pdfs < cap) {
      seen(`statement of ${p.payDate}`);
      try { st = parseStatement(await get(statementUrl(p.href)!)); extra += 1; } catch (err) { failed = true; if (err instanceof WorkforceSignedOut) pdfsLeft = 0; }
    }
    if (st) statements.push(await withSlip({ payDate: p.payDate, order: p.order, ...st.period, ...slipOf(old, st.period.gross) }, p.pdf));
    else if (old) statements.push(old);
  }
  return { store: { version: 1, at: now, years, w2, statements: statements.concat(outOfReach(kept?.statements ?? [], items)) }, statements: picked + extra, pdfs };
}

/**
 * What a read brought against the kept copy (owner 2026-12-07: "if there are updates I want to see what was updated"):
 * the new pay dates and the newest of them, the W-2 forms not there before, the years whose amounts changed with no new
 * pay date (a correction; the deduction lines an older script did not read are none). Nothing kept: everything read is new
 */
export function workforceNews(kept: WorkforceStore | null, now: WorkforceStore): WorkforceNews {
  const before = new Map((kept?.years ?? []).map((y) => [y.year, y] as const));
  const plain = ({ asOf: _asOf, deductions, ...y }: PayYear, names: boolean) => JSON.stringify(names ? { ...y, deductions } : y);
  let payDates = 0;
  let lastPayDate = '';
  const years: string[] = [];
  now.years.forEach((y) => {
    const b = before.get(y.year);
    const more = y.payDates - (b?.payDates ?? 0);
    if (more > 0) { payDates += more; if (y.lastPayDate > lastPayDate) lastPayDate = y.lastPayDate; } else if (b && plain(b, !!b.deductions) !== plain(y, !!b.deductions)) years.push(y.year);
  });
  const key = (w: W2) => `${w.year}|${w.form}|${w.jurisdiction}|${w.label}`;
  const had = new Set((kept?.w2 ?? []).map(key));
  return { payDates, lastPayDate, w2: now.w2.filter((w) => !had.has(key(w))).length, years };
}

/** the statements as the sheet has them: without what the script notes about its own reads of the PDFs */
export const sheetStatements = (list: readonly PayStatement[] | undefined): PayStatement[] => (list ?? []).map(({ slipVersion: _slipVersion, slipTried: _slipTried, ...s }) => s);

/** the same pay and W-2 numbers, whatever the read times */
export function sameWorkforce(a: WorkforceStore, b: WorkforceStore): boolean {
  const plain = (s: WorkforceStore) => JSON.stringify([s.years.map(({ asOf: _asOf, ...y }) => y), s.w2.map(({ asOf: _asOf, ...w }) => w), sheetStatements(s.statements)]);
  return plain(a) === plain(b);
}

/** the well formed statement rows as the store's `statements`; none: the key is left out */
function statementsPart(rows: unknown): Pick<WorkforceStore, 'statements'> {
  const good = (list(rows) as unknown as PayStatement[]).filter((s) => DAY.test(text(s.payDate))).map((s) => ({ ...s, taxes: s.taxes ?? {} }));
  return good.length ? { statements: good } : {};
}

/**
 * The scripts 0.1.156 and 0.1.157 kept the taxes and the pre-tax money of every paycheck with a minus (takenSigns). Over a
 * year of pay the taxes are never below zero, so such a year is turned back. The deduction lines of that read are dropped:
 * they mix both signs, and without them the script asks for the statements once more
 */
function turnedBack(wf: WorkforceStore): WorkforceStore {
  const byYear = new Map<string, { gross: number; taxes: number }>();
  (wf.statements ?? []).forEach((s) => {
    const sum = byYear.get(s.payDate.slice(0, 4)) ?? { gross: 0, taxes: 0 };
    byYear.set(s.payDate.slice(0, 4), { gross: sum.gross + s.gross, taxes: Object.keys(s.taxes).reduce((n, name) => n + s.taxes[name]!, sum.taxes) });
  });
  const wrong = (day: string): boolean => { const sum = byYear.get(day.slice(0, 4)); return !!sum && sum.gross > 0 && sum.taxes < 0; };
  if (!(wf.statements ?? []).some((s) => wrong(s.payDate))) return wf;
  const back = (n: number): number => cents(0 - n);
  return {
    ...wf,
    years: wf.years.map(({ deductions: _deductions, ...y }) => y),
    statements: wf.statements!.map(({ deductions, ...s }) => (wrong(s.payDate)
      ? { ...s, pretax401k: back(s.pretax401k), otherPretax: back(s.otherPretax), taxes: Object.fromEntries(Object.keys(s.taxes).map((name) => [name, back(s.taxes[name]!)])) }
      : { ...s, ...(deductions ? { deductions } : {}) })),
  };
}

/** the stored copy back: well formed or null */
export function parseWorkforceStore(raw: unknown): WorkforceStore | null {
  try {
    const s = obj(typeof raw === 'string' ? JSON.parse(raw) : raw);
    if (!s || s.version !== 1 || typeof s.at !== 'string' || !Array.isArray(s.years) || !Array.isArray(s.w2)) return null;
    return turnedBack({ version: 1, at: s.at, years: s.years.filter((y) => /^\d{4}$/.test(text(obj(y)?.year))) as PayYear[], w2: s.w2.filter((w) => /^\d{4}$/.test(text(obj(w)?.year))) as W2[], ...statementsPart(s.statements) });
  } catch {
    return null;
  }
}

/** one row of the deductions tab: a line of a year (`payDate`: the statement read, `order` 0) or of one paycheck */
export interface WorkforceDeductionRow extends PayDeduction { year: string; span: 'year' | 'paycheck'; payDate: string; order: number }
/** the deduction lines of the store as rows. A year or a paycheck read with no line at all keeps one row with no name and $0, so it does not read back as "not read yet" */
export function deductionRows(wf: WorkforceStore): WorkforceDeductionRow[] {
  const none: PayDeduction = { category: '', name: '', pretax: false, amount: 0 };
  const rows = (lines: PayDeduction[] | undefined, of: Pick<WorkforceDeductionRow, 'year' | 'span' | 'payDate' | 'order'>) => (lines ? (lines.length ? lines : [none]).map((d) => ({ ...of, ...d })) : []);
  return wf.years.flatMap((y) => rows(y.deductions, { year: y.year, span: 'year', payDate: y.readPayDate, order: 0 }))
    .concat((wf.statements ?? []).flatMap((s) => rows(s.deductions, { year: s.payDate.slice(0, 4), span: 'paycheck', payDate: s.payDate, order: s.order })));
}

/** the store from the sheet's four tabs; null when the pay tab is empty. No rows of a year or a paycheck: its lines are not read yet */
export function workforceFromRows(pay: readonly PayYear[], w2: readonly W2[], at: string, statements: readonly PayStatement[] = [], deductions: readonly WorkforceDeductionRow[] = []): WorkforceStore | null {
  const lines = new Map<string, PayDeduction[]>();
  deductions.forEach((r) => {
    const k = r.span === 'year' ? r.year : `${r.payDate}|${r.order}`;
    const of = lines.get(k) ?? [];
    if (r.name) of.push({ category: r.category, name: r.name, pretax: r.pretax, amount: r.amount });
    lines.set(k, of);
  });
  const withLines = <T extends object>(x: T, k: string): T => (lines.has(k) ? { ...x, deductions: lines.get(k)! } : x);
  const years = pay.filter((y) => /^\d{4}$/.test(y.year)).map((y) => withLines({ ...y, taxes: y.taxes ?? {} }, y.year)).sort((a, b) => (a.year < b.year ? 1 : -1));
  if (!years.length) return null;
  return turnedBack({ version: 1, at, years, w2: w2.filter((w) => /^\d{4}$/.test(w.year)).slice(), ...statementsPart(statements.map((s) => withLines(s, `${s.payDate}|${s.order}`))) });
}

/** the pay of one tax year, or null */
export const payOfYear = (store: WorkforceStore | null, year: string): PayYear | null => store?.years.find((y) => y.year === year) ?? null;
