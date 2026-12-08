/// <reference lib="esnext" />
import { PART_WORDS, type UpcomingPart } from '../app/upcoming-tax';
import { t } from '../app/i18n';
import { usd } from '../app/format';
import { TONE_CLASS, partTone } from './taxTone';

type Parts = ReadonlyArray<{ part: UpcomingPart; usd: number }>;
const HINT = (): string => t('The payouts by tax: Tax-free and Tax-deferred by the account they go to; in a taxable account Qualified or Ordinary by how Fidelity marked the ticker\'s payments, else by what the security is (estimates included); No data when there is nothing to tell');
/** "Tax-free / Qualified / Ordinary" or "$1.00 / $2.00 / $3.00": only the parts that have money, each in its tax colour
 * (owner 2026-12-02: the colours of the allocation slices), the slashes quiet */
function Split({ parts, text }: { parts: Parts; text: (p: Parts[number]) => string }) {
  return <>{parts.map((p, i) => <span key={p.part}>{i > 0 && ' / '}<span className={TONE_CLASS[partTone(p.part)]} data-tax-part={p.part}>{text(p)}</span></span>)}</>;
}
const nameOf = (p: Parts[number]): string => t(PART_WORDS[p.part]);
const usdOf = (p: Parts[number]): string => usd(p.usd);

/**
 * The second line of a Total (owner 2026-12-02): the names of the tax parts under the words, their dollars under the
 * sum; nothing when no payout has a known amount
 */
export function TaxSplit({ parts }: { parts: Parts }) {
  if (!parts.length) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs text-slate-500 dark:text-slate-400" title={HINT()} data-tax-split>
      <span><Split parts={parts} text={nameOf} /></span>
      <span className="num whitespace-nowrap"><Split parts={parts} text={usdOf} /></span>
    </div>
  );
}

/** the same line as table cells: the names over `span` columns, `before` empty cells, the dollars in the last one */
export function TaxSplitRow({ parts, span, before }: { parts: Parts; span: number; before: number }) {
  if (!parts.length) return null;
  return (
    <tr className="text-xs text-slate-500 dark:text-slate-400" title={HINT()} data-tax-split>
      <td colSpan={span}><Split parts={parts} text={nameOf} /></td>
      {Array.from({ length: before }, (_, i) => <td key={`b${i}`} />)}
      <td className="num whitespace-nowrap text-right"><Split parts={parts} text={usdOf} /></td>
    </tr>
  );
}
