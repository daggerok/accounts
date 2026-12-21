/// <reference lib="esnext" />
// The annual numbers of a stock (plan composable-screener, step 4): the `annual` table of a ticker file of the data repo
// compounders-scores (`api/tickers/<T>.json`, up to 15 fiscal years, newest first), cut to the columns the fundamentals rules
// read, and the money formulas over them. Framework free

/** the columns the fundamentals rules read, index 0 the latest fiscal year; a value that is not a number is null */
export interface AnnualRows { end: string[]; revenue: Array<number | null>; netIncome: Array<number | null>; fcf: Array<number | null>; debt: Array<number | null>; cash: Array<number | null>; equity: Array<number | null>; operatingIncome: Array<number | null>; taxRate: Array<number | null>;
  /** the diluted share count of the `fiscalYears` table, index 0 the latest fiscal year; [] when the file has no such table or column */
  sharesDiluted: Array<number | null> }

const NUMBER_COLUMNS = ['revenue', 'netIncome', 'fcf', 'debt', 'cash', 'equity', 'operatingIncome', 'taxRate'] as const;

/** `annual` of a compounders-scores ticker file ({fields, rows}); null for another shape or no rows. The columns are found by
 * name, so a column added or moved in the file changes nothing; a column that is absent is all nulls */
export function parseAnnual(detail: unknown): AnnualRows | null {
  const d = detail as { annual?: { fields?: unknown; rows?: unknown } } | null;
  const a = d && typeof d === 'object' ? d.annual : undefined;
  if (!a || typeof a !== 'object' || !Array.isArray(a.fields) || !Array.isArray(a.rows)) return null;
  const fields = a.fields as unknown[];
  const rows = (a.rows as unknown[]).filter((r): r is unknown[] => Array.isArray(r));
  if (!rows.length) return null;
  const at = (name: string): number => fields.indexOf(name);
  const endAt = at('end');
  const numbers = (name: string): Array<number | null> => {
    const i = at(name);
    return rows.map((r) => {
      const v = i < 0 ? null : r[i];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    });
  };
  const out = { end: rows.map((r) => (endAt >= 0 && typeof r[endAt] === 'string' ? (r[endAt] as string) : '')) } as AnnualRows;
  NUMBER_COLUMNS.forEach((c) => { out[c] = numbers(c); });
  out.sharesDiluted = sharesOf(detail);
  return out;
}

/** the `sharesDiluted` column of the `fiscalYears` table ({fields, rows}, newest first); [] for no table, no rows or no column */
function sharesOf(detail: unknown): Array<number | null> {
  const f = (detail as { fiscalYears?: { fields?: unknown; rows?: unknown } } | null)?.fiscalYears;
  if (!f || typeof f !== 'object' || !Array.isArray(f.fields) || !Array.isArray(f.rows)) return [];
  const i = (f.fields as unknown[]).indexOf('sharesDiluted');
  if (i < 0) return [];
  return (f.rows as unknown[]).filter((r): r is unknown[] => Array.isArray(r)).map((r) => (typeof r[i] === 'number' && Number.isFinite(r[i]) ? (r[i] as number) : null));
}

const known = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** growth of one year in percent; null when either is missing or the base is at or below zero */
export const yoyPct = (now: number | null | undefined, before: number | null | undefined): number | null =>
  (known(now) && known(before) && before > 0 ? (now / before - 1) * 100 : null);

/** compound growth a year over `years`, in percent; null when either is missing or either is at or below zero */
export const cagrPct = (now: number | null | undefined, before: number | null | undefined, years: number): number | null =>
  (known(now) && known(before) && now > 0 && before > 0 && years > 0 ? ((now / before) ** (1 / years) - 1) * 100 : null);

/** the coefficient of variation in percent: the population standard deviation over the mean; null for no values or a mean at or below zero */
export function covPct(values: number[]): number | null {
  if (!values.length) return null;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  if (!(mean > 0)) return null;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return (Math.sqrt(variance) / mean) * 100;
}

/** the largest fall from the best value so far, in percent of that best value, over a series oldest first; 0 when it never falls */
export function maxDrawdownPct(oldestFirst: number[]): number {
  let peak = -Infinity;
  let worst = 0;
  oldestFirst.forEach((v) => {
    if (v > peak) peak = v;
    if (peak > 0) worst = Math.max(worst, ((peak - v) / peak) * 100);
  });
  return worst;
}

/** net debt over capital (net debt plus equity) of the latest fiscal year, in percent; at or below 0 when cash covers the debt;
 * null when a value is missing or the capital is at or below zero (equity eaten by losses or buybacks leaves no capital to compare) */
export function netDebtToCapitalPct(a: AnnualRows | undefined): number | null {
  const d = a?.debt[0], c = a?.cash[0], e = a?.equity[0];
  if (!known(d) || !known(c) || !known(e)) return null;
  const nd = d - c;
  const capital = nd + e;
  return capital > 0 ? (nd / capital) * 100 : null;
}

/** the average ROE of the last `years` fiscal years in percent: net income over the year-end equity of each year; null when a
 * value is missing or any equity is at or below zero */
export function roeAvgPct(a: AnnualRows, years: number): number | null {
  if (years < 1) return null;
  let sum = 0;
  for (let i = 0; i < years; i += 1) {
    const ni = a.netIncome[i], e = a.equity[i];
    if (!known(ni) || !known(e) || e <= 0) return null;
    sum += (ni / e) * 100;
  }
  return sum / years;
}

/** the return on invested capital of the latest fiscal year in percent: the operating income after tax (the tax rate is a fraction of
 * 0 to 1 in the file, clamped to it) over the invested capital, debt plus equity less cash; null when a value is missing or the capital
 * is at or below zero */
export function roicPct(a: AnnualRows | undefined): number | null {
  const oi = a?.operatingIncome[0], tax = a?.taxRate[0], d = a?.debt[0], e = a?.equity[0], c = a?.cash[0];
  if (!known(oi) || !known(tax) || !known(d) || !known(e) || !known(c)) return null;
  const capital = d + e - c;
  return capital > 0 ? ((oi * (1 - Math.min(1, Math.max(0, tax)))) / capital) * 100 : null;
}

/** the change of the diluted share count over the last `years` fiscal years in percent (latest over the one `years` back, minus 1);
 * negative when the company shrank its shares; null when either count is missing or the base is at or below zero */
export function sharesChangePct(a: AnnualRows | undefined, years: number): number | null {
  const now = a?.sharesDiluted[0], before = a?.sharesDiluted[years];
  return known(now) && known(before) && before > 0 && years > 0 ? (now / before - 1) * 100 : null;
}
