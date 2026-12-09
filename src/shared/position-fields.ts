/// <reference lib="esnext" />
/** The raw position fields the viewer reads back from the sheet (owner 2026-12-08: "if we are not using it why we writing it?").
 * Every other key of `fields` stays in the script's own stored dataset and never goes into the fidelity_positions JSON cell. */
export const SHEET_FIELDS: readonly string[] = [
  // the field columns
  'cost_basis_per_share', 'meta_account_type', 'meta_cost_basis_type', 'is_hard_to_borrow', 'last_price_change', 'last_price_change_pct',
  'open_price', 'last_price_previous_close', 'bid_price', 'bid_size', 'ask_price', 'ask_size', 'volume', 'average_volume_10_day',
  'average_volume_90_day', 'week_52_high', 'week_52_low', 'year_high_date', 'year_low_date', 'volatility_30_day', 'volatility_250_day',
  'dividend_amount', 'pe_ratio', 'pct_float', 'short_interest', 'short_interest_ratio', 'shares_outstanding', 'earnings_announcement_date',
  'equity_summary_rating', 'industry', 'sub_industry', 'morningstar_rate', 'morningstar_category', 'expense_ratio_gross', 'expense_ratio_net',
  'ytd_daily', 'one_year', 'three_year', 'five_year', 'ten_year', 'symbol_cusip', 'meta_security_type', 'is_optionable', 'currency',
  'distribution_yield_date', 'sec_yield_date', 'volatility_10_day', 'volatility_60_day', 'volatility_90_day', 'volatility_120_day',
  'previous_short_interest', 'industry_group', 'headline_time_text', 'meta_holding_type', 'is_loaned',
  // sort keys
  'equity_summary_score', 'headline_time',
  // helper fields of the cells
  'day_range_low', 'day_range_high', 'text',
  // view marks
  'sector', 'ex_date', 'distribution_yield',
];

const KEEP = new Set(SHEET_FIELDS);

/** a new object with only the keys the viewer reads, in the order the input has them */
export function sheetFields(fields: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const k of Object.keys(fields)) if (KEEP.has(k)) out[k] = fields[k]!;
  return out;
}
