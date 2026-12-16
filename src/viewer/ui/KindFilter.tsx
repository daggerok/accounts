import { t } from '../app/i18n';
import type { Kind } from '../app/derive';
import type { TaxPick } from '../app/pair';
import { TwoPills } from './TwoPills';

// Funds and Stocks for any card (owner 2026-11-24: movers, income, ex-dividend dates; no All; the pills of the Accounts
// order): each pill switches on and off on its own, both on or both off shows every security
export function KindFilter({ value, label, title, onChange }: { value: Kind; label: string; title?: string; onChange: (k: Kind) => void }) {
  return <TwoPills name="kind" value={value} a={{ key: 'fund', text: t('Funds') }} b={{ key: 'stock', text: t('Stocks') }} label={label} title={title ?? t('Both on or both off: every security')} onChange={onChange} />;
}

// Qualified and Ordinary on the reports (owner 2026-12-01): a security by how its dividends are taxed (app/qualified.ts),
// both on or both off shows every security, also one with no dividend
export function TaxFilter({ value, label, onChange }: { value: TaxPick; label: string; onChange: (k: TaxPick) => void }) {
  return <TwoPills name="tax" value={value} a={{ key: 'qualified', text: t('Qualified') }} b={{ key: 'ordinary', text: t('Ordinary') }} label={label} title={t('Both on or both off: every security; Qualified and Ordinary include the estimates (likely)')} onChange={onChange} />;
}
