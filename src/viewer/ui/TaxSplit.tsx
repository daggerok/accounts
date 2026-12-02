/// <reference lib="esnext" />
import { PART_WORDS, type UpcomingPart } from '../app/upcoming-tax';
import { t } from '../app/i18n';
import { usd } from './format';

type Parts = ReadonlyArray<{ part: UpcomingPart; usd: number }>;
const HINT = (): string => t('The payouts by tax: Tax-free and Tax-deferred by the account they go to; in a taxable account Qualified or Ordinary by how Fidelity marked the ticker\'s payments, else by what the security is (estimates included); No data when there is nothing to tell');
/** "Tax-free / Qualified / Ordinary", only the parts that have money */
export const splitNames = (parts: Parts): string => parts.map((p) => t(PART_WORDS[p.part])).join(' / ');
/** "$4.00 / $46.00 / $34.10", in the order of the names */
export const splitAmounts = (parts: Parts): string => parts.map((p) => usd(p.usd)).join(' / ');

/**
 * The second line of a Total (owner 2026-12-02): the names of the tax parts under the words, their dollars under the
 * sum; nothing when no payout has a known amount
 */
export function TaxSplit({ parts }: { parts: Parts }) {
  if (!parts.length) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs text-slate-500 dark:text-slate-400" title={HINT()} data-tax-split>
      <span>{splitNames(parts)}</span>
      <span className="num whitespace-nowrap">{splitAmounts(parts)}</span>
    </div>
  );
}

/** the same line as table cells: the names over `span` columns, `before` empty cells, the dollars in the last one */
export function TaxSplitRow({ parts, span, before }: { parts: Parts; span: number; before: number }) {
  if (!parts.length) return null;
  return (
    <tr className="text-xs text-slate-500 dark:text-slate-400" title={HINT()} data-tax-split>
      <td colSpan={span}>{splitNames(parts)}</td>
      {Array.from({ length: before }, (_, i) => <td key={`b${i}`} />)}
      <td className="num whitespace-nowrap text-right">{splitAmounts(parts)}</td>
    </tr>
  );
}
