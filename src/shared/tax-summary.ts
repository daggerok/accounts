/// <reference lib="esnext" />
// Fidelity's Tax Info YTD summary (owner 2026-12-03: "so we will have like a Fidelity Tax Summary info"): the boxes of
// the year's 1099 forms per account as they stand so far (1099-DIV, 1099-INT, 1099-MISC, 1099-OID and the margin
// interest paid) and the realized short and long term gain or loss, read with the page's session (a read: the request
// Fidelity's own Tax Info YTD page makes; owner 2026-12-03: "no read as you reading, its not so hard", so it goes along
// with the other reads). One request carries several accounts. The numbers are preliminary until the 1099 comes: the
// current year is read again and again, the year before too while its forms may still change, the years before once. Framework-free: the
// userscript reads, the sheet keeps it in fidelity_tax_summary, the viewer sums what it shows
import { isoFromUs } from './dates';
export const TAX_SUMMARY_URL = '/ftgw/digital/api-ytd-tax-info/api/tax-info-summary/v1';

/** one account's year so far */
export interface TaxYtd {
  asOf: string; // ISO day of Fidelity's numbers
  // "<form> <box>" -> dollars, e.g. "1099-DIV 1A"; a zero says "read, nothing there"; a box with a text instead of a
  // number ("Various", "N/A") is left out
  boxes: Record<string, number>;
  shortTerm: number | null; // the realized short term net gain or loss; null when Fidelity gives none
  longTerm: number | null;
}
/** tax year -> account number -> its year so far */
export interface TaxSummary { years: Record<string, Record<string, TaxYtd>> }

/** the request body of the Tax Info YTD page for some accounts and one year (no `parameters` wrapper: that gives 400) */
export function taxSummaryRequest(accounts: ReadonlyArray<{ number: string }>, year: number): unknown {
  return { returnGainLoss: true, acctDetails: accounts.map((a) => ({ acctNum: a.number })), taxYear: year };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
// "1,234.56" or a number reads as a number; a text, an empty cell or a blank reads as null
const amount = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = str(v).replace(/[$,\s]/g, '');
  if (!/^[-+]?\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
// an ISO day as it is, a US one (MM/DD/YYYY) turned around, anything else none
const isoDay = (v: unknown): string => {
  const s = str(v);
  if (/^\d{4}-\d\d-\d\d/.test(s)) return s.slice(0, 10);
  return isoFromUs(s);
};

/**
 * One answer: the year and each account's boxes and gains. Only the box rows (recordType A) whose amount is a number
 * count; the total rows (no recordType) are left out, the viewer sums by itself. Throws when the answer has no
 * accounts list (Fidelity changed it)
 */
export function parseTaxSummary(json: unknown): { year: string; accounts: Record<string, TaxYtd> } {
  const sum = (json as { data?: { getTaxInfoSummary?: { taxActivitySummary?: { taxYear?: unknown; acctDetails?: unknown } } } } | null)?.data?.getTaxInfoSummary?.taxActivitySummary;
  const list = sum?.acctDetails;
  if (!Array.isArray(list)) throw new Error('tax summary: no acctDetails in the answer');
  const accounts: Record<string, TaxYtd> = {};
  list.forEach((a) => {
    const acct = (a ?? {}) as { acctNum?: unknown; asOfDate?: unknown; taxIncomeSummary?: unknown; gainLossSummary?: unknown };
    const number = str(acct.acctNum);
    if (!number) return;
    const boxes: Record<string, number> = {};
    (Array.isArray(acct.taxIncomeSummary) ? acct.taxIncomeSummary : []).forEach((r) => {
      const row = (r ?? {}) as Record<string, unknown>;
      const form = str(row.formType);
      const box = str(row.boxNumber);
      const n = amount(row.transactionAmount);
      const k = `${form} ${box}`;
      if (row.recordType === 'A' && form && box && n !== null && !(k in boxes)) boxes[k] = n;
    });
    const gl = (acct.gainLossSummary ?? {}) as { shortTermNet?: unknown; longTermNet?: unknown };
    accounts[number] = { asOf: isoDay(acct.asOfDate), boxes, shortTerm: amount(gl.shortTermNet), longTerm: amount(gl.longTermNet) };
  });
  return { year: str(sum?.taxYear), accounts };
}

/**
 * The years to ask for on `today` (YYYY-MM-DD), oldest first: the current one always, and the year before from
 * January 1 to April 15, while its forms come and may still be corrected (the filing season)
 */
export function taxYearsToRead(today: string): number[] {
  const year = Number(today.slice(0, 4));
  return today.slice(5, 10) <= '04-15' ? [year - 1, year] : [year];
}

/** per tax year the taxable accounts whose past year was asked for and Fidelity named nothing: not asked again */
export type TaxYearsAsked = Record<string, string[]>;
/** the stored marks, checked; anything malformed reads as not asked */
export function cleanTaxYearsAsked(v: unknown): TaxYearsAsked {
  const out: TaxYearsAsked = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  Object.entries(v).forEach(([y, list]) => { if (/^\d{4}$/.test(y) && Array.isArray(list)) out[y] = list.filter((n): n is string => typeof n === 'string'); });
  return out;
}

/**
 * The past years to read once, oldest first (owner 2026-12-24: "since 2023 would be good to have", "or depends on adp"):
 * the years ADP has pay statements of, before the ones read every time (taxYearsToRead), while one of these accounts is
 * neither stored for the year nor marked as asked with no answer
 */
export function pastTaxYears(today: string, payYears: readonly string[], have: TaxSummary | undefined, asked: TaxYearsAsked, accounts: ReadonlyArray<{ number: string }>): number[] {
  const first = taxYearsToRead(today)[0]!;
  return Array.from(new Set(payYears))
    .filter((y) => /^\d{4}$/.test(y) && Number(y) < first && accounts.some((a) => !have?.years[y]?.[a.number] && (asked[y] ?? []).indexOf(a.number) < 0))
    .map(Number).sort((a, b) => a - b);
}

/** the summary after a read of one year: the accounts read replace theirs of that year, every other one is kept */
export function withTaxYear(old: TaxSummary | undefined, year: string, accounts: Record<string, TaxYtd>): TaxSummary {
  const years: Record<string, Record<string, TaxYtd>> = { ...(old?.years ?? {}) };
  years[year] = { ...(years[year] ?? {}), ...accounts };
  return { years };
}

/** a stored copy, checked; anything else is undefined */
export function cleanTaxSummary(v: unknown): TaxSummary | undefined {
  const obj = (x: unknown): boolean => !!x && typeof x === 'object' && !Array.isArray(x);
  const s = v as TaxSummary | null;
  if (!obj(s) || !obj(s!.years)) return undefined;
  return Object.keys(s!.years).every((y) => obj(s!.years[y])) ? s! : undefined;
}

// the due rule: every hour, and after each read of Positions (its numbers moved), but never sooner than 5 minutes after
// the last read
const TAX_SUMMARY_GAP_MS = 60 * 60_000;
const TAX_SUMMARY_MIN_MS = 5 * 60_000;
/** times in ms; null = never */
export function taxSummaryDue(lastRead: number | null, lastGridRead: number | null, now: number): boolean {
  if (lastRead === null) return true;
  if (now - lastRead < TAX_SUMMARY_MIN_MS) return false;
  return (lastGridRead !== null && lastGridRead > lastRead) || now - lastRead >= TAX_SUMMARY_GAP_MS;
}

/** the rows of the sheet's fidelity_tax_summary tab: one per account, year and box; the gains as form "gain-loss" */
export interface TaxSummaryRow { account: string; year: string; form: string; box: string; amount: number; asOf: string }
const GAIN_LOSS = 'gain-loss';
export function taxSummaryRows(s: TaxSummary): TaxSummaryRow[] {
  const out: TaxSummaryRow[] = [];
  Object.keys(s.years).sort().forEach((year) => {
    const accounts = s.years[year]!;
    Object.keys(accounts).sort().forEach((account) => {
      const t = accounts[account]!;
      Object.keys(t.boxes).forEach((k) => {
        const at = k.indexOf(' ');
        out.push({ account, year, form: k.slice(0, at), box: k.slice(at + 1), amount: t.boxes[k]!, asOf: t.asOf });
      });
      if (t.shortTerm !== null) out.push({ account, year, form: GAIN_LOSS, box: 'short-term', amount: t.shortTerm, asOf: t.asOf });
      if (t.longTerm !== null) out.push({ account, year, form: GAIN_LOSS, box: 'long-term', amount: t.longTerm, asOf: t.asOf });
    });
  });
  return out;
}
/** the summary back from its rows; undefined when there are none */
export function taxSummaryFromRows(rows: TaxSummaryRow[]): TaxSummary | undefined {
  const years: Record<string, Record<string, TaxYtd>> = {};
  rows.forEach((r) => {
    if (!r.account || !r.year || !r.form || !r.box || typeof r.amount !== 'number' || !Number.isFinite(r.amount)) return;
    const accounts = years[r.year] = years[r.year] ?? {};
    const t = accounts[r.account] = accounts[r.account] ?? { asOf: '', boxes: {}, shortTerm: null, longTerm: null };
    if ((r.asOf ?? '') > t.asOf) t.asOf = r.asOf;
    if (r.form === GAIN_LOSS) {
      if (r.box === 'short-term') t.shortTerm = r.amount;
      if (r.box === 'long-term') t.longTerm = r.amount;
    } else t.boxes[`${r.form} ${r.box}`] = r.amount;
  });
  return Object.keys(years).length ? { years } : undefined;
}
