/// <reference lib="esnext" />
import { siteDate } from '../app/format';
import { t } from '../app/i18n';

// The left side of a payout row (rules/reusable-components.md: Upcoming and Past): the ticker with its yield and the tax
// tag, both dates under it. On a narrow card only whole pieces move to the next line: the tag (flush left, the gap is the
// margin before it) and the pay date with its name; the yield stays by its ticker and no date breaks at its hyphens
export function PayoutLines({ ticker, note, tag, ex, pay }: { ticker: React.ReactNode; note?: string | null; tag?: React.ReactNode; ex: string | undefined; pay: string | undefined }) {
  return (
    <div className="min-w-0" data-payout-lines>
      <div>
        <span className="mr-2 whitespace-nowrap"><span className="font-semibold">{ticker}</span>{note && <span className="num ml-2 text-xs text-muted" title={t('Yield a year / payments a year')} data-yield-note>{note}</span>}</span><wbr />{tag}
      </div>
      <div className="text-xs text-muted" data-ex-pay>
        <span className="whitespace-nowrap">{t('ex date: {ex}', { ex: siteDate(ex) })}</span> <span className="whitespace-nowrap">{t('pay date: {pay}', { pay: siteDate(pay) })}</span>
      </div>
    </div>
  );
}
