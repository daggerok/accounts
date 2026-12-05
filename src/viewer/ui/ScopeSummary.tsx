/// <reference lib="esnext" />
import type { AdpStore } from '../../shared/adp/mykplan';
import type { Account, Dataset } from '../../shared/model';
import type { AdpSourceChip } from '../app/adp-sources';
import { t } from '../app/i18n';
import { AdpSummary } from './AdpSummary';
import { Summary } from './Summary';

// Summary of the scope tree (owner 2026-12-03): Fidelity alone is exactly today's Fidelity Summary, the 401k alone today's
// ADP Summary, both: Fidelity first, then ADP mykplan ("Order: Fidelity first, then ADP mykplan")

/** the head of one source's part of a page that shows several */
export function SourceHead({ name, note }: { name: string; note?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 lg:mb-4" data-source-head>
      <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">{name}</h2>
      {note && <span className="text-xs text-slate-500 dark:text-slate-400">{note}</span>}
    </div>
  );
}

export function ScopeSummary({ ds, accounts, adp, hidden, title, fidelityTitle, titleHint, today }: {
  ds: Dataset | null; accounts: Account[]; adp: AdpStore | null; hidden: readonly AdpSourceChip[];
  title: string; fidelityTitle: string; titleHint?: string; today: string;
}) {
  const fidelity = ds && accounts.length ? ds : null;
  if (fidelity && !adp) return <Summary ds={fidelity} accounts={accounts} title={title} titleHint={titleHint} today={today} />;
  if (!fidelity) return adp ? <AdpSummary store={adp} hidden={hidden} today={today} /> : null;
  return (
    <div className="flex flex-col" data-scope-summary="separate">
      <SourceHead name={t('Fidelity')} />
      <Summary ds={fidelity} accounts={accounts} title={fidelityTitle} titleHint={titleHint} today={today} />
      <div className="mt-8 lg:mt-10"><SourceHead name={t('ADP mykplan 401k')} /></div>
      {adp && <AdpSummary store={adp} hidden={hidden} today={today} />}
    </div>
  );
}
