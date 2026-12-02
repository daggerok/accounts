/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { shareOf, taxRow, TAX_SUB, type IncomeTax, type TaxLine } from '../app/income-tax';
import { DASH, pct, usd } from './format';
import { TONE_CLASS, TONE_COLOR } from './taxTone';

/**
 * The tax block of an Income tile (owner 2026-12-02: the plain lines were "not good looking"; design by the Fable UI/UX
 * review): a thin bar of Received by tax kind, then a mini table, one row a line of `taxLines`: a colour mark, the name,
 * the dollars at the right, the share small after them. Colours as gains and losses (ui/taxTone.ts: Tax-free green,
 * Qualified the strong text colour, Ordinary amber), the neutral kinds one grey at three strengths; Taxable is a subtotal with a hollow mark, its
 * parts indented and quiet. Each part is its own subgrid row of the tile, so the same line of every tile stays level
 */
const soft = (p: number): string => `color-mix(in srgb, var(--s-other) ${p}%, transparent)`;
const TAX_COLOR: Record<TaxLine, string> = { free: TONE_COLOR.free, deferred: 'var(--s-other)', taxable: 'transparent', qualified: TONE_COLOR.qualified, ordinary: TONE_COLOR.ordinary, interest: soft(65), unmarked: soft(35) };
const BAR = ['free', 'deferred', 'qualified', 'ordinary', 'interest', 'unmarked'] as const;
// [name, how it is counted]
const WORDS = (): Record<TaxLine, [string, string]> => ({
  free: [t('Tax-free'), t('Paid into Roth, HSA and 529 accounts: no tax on it. The share is of Received')],
  deferred: [t('Tax-deferred'), t('Paid into traditional IRA and other retirement accounts: taxed only when taken out. The share is of Received')],
  taxable: [t('Taxable'), t('Paid into the taxable accounts: Qualified, Ordinary, Interest and Not yet defined together. The share is of Received')],
  qualified: [t('Qualified'), t("Taxable dividends Fidelity's tax info marks qualified: taxed at the lower long-term rate. The share is of the taxable dividends Fidelity has marked, Qualified and Ordinary together; preliminary until the 1099")],
  ordinary: [t('Ordinary'), t("Taxable dividends Fidelity's tax info marks non-qualified: taxed as ordinary income. The share is of the taxable dividends Fidelity has marked, Qualified and Ordinary together; preliminary until the 1099")],
  interest: [t('Interest'), t('Interest in the taxable accounts: taxed as ordinary income')],
  unmarked: [t('Not yet defined'), t("Taxable dividends Fidelity's tax info does not list yet: it marks a payment some days after it, so they move to Qualified or Ordinary later")],
});

/** Received by tax kind, left to right; a segment's width is its share of Received (its tooltip says so) */
export function IncomeTaxBar({ tax, received }: { tax: IncomeTax | null; received: number | null }) {
  const words = WORDS();
  return (
    <div className="mt-2 flex h-1.5 gap-px overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" data-income-tax-bar>
      {tax && BAR.map((k) => {
        const w = shareOf(Math.max(0, tax[k]), received ?? 0);
        return w ? <div key={k} style={{ width: `${w}%`, background: TAX_COLOR[k] }} title={`${words[k][0]}: ${usd(tax[k])} (${pct(w)})`} data-tax-segment={k} /> : null;
      })}
    </div>
  );
}

/** one line: the mark, the name, the dollars and the share; under 11.5rem of width the share goes under the dollars */
export function IncomeTaxRow({ line, tax, received, first }: { line: TaxLine; tax: IncomeTax | null; received: number | null; first?: boolean }) {
  const [name, hint] = WORDS()[line];
  const row = tax ? taxRow(line, tax, received ?? 0) : null;
  const sub = TAX_SUB.has(line);
  // the name and the dollars of a tax kind in its colour, as the Upcoming dividends words (owner 2026-12-02: "now we can
  // use colors for tax free, qualif. and ordinary as on Upcoming divs"); the share stays quiet
  const tone = line === 'free' || line === 'qualified' || line === 'ordinary' ? TONE_CLASS[line] : '';
  return (
    <div className={`@container text-xs ${first ? 'mt-1.5' : ''}`} title={hint} data-income-tax={line}>
      <div className={`flex items-start gap-x-1.5 ${sub ? 'pl-2 text-slate-500 dark:text-slate-400' : 'font-medium text-slate-700 dark:text-slate-200'}`}>
        <span className={`mt-1 size-2 shrink-0 rounded-sm ${line === 'taxable' ? 'border border-slate-400 dark:border-slate-500' : ''}`} style={{ background: TAX_COLOR[line] }} aria-hidden />
        <span className={`min-w-0 ${tone}`}>{name}</span>
        <span className={`num ml-auto flex flex-col items-end whitespace-nowrap @[11.5rem]:flex-row @[11.5rem]:items-baseline @[11.5rem]:gap-1 ${tone}`} data-tone={tone ? line : undefined}>
          {row ? usd(row.usd) : DASH}
          {row?.share != null && <span className="text-[10px] font-normal leading-3 text-slate-400 dark:text-slate-500">{pct(row.share)}</span>}
        </span>
      </div>
    </div>
  );
}
