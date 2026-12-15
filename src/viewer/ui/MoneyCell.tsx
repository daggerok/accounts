/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { signedUsd, tone } from '../app/format';

/**
 * A table cell of signed dollars, green or red, right-aligned: the Combined Summary's P&L by kind and the TR check of
 * Summary. "--" for no number, with `none` as its tooltip ("Not available from this source" by default). `tint`: the
 * class instead of green or red, for an amount that is no profit or loss (a difference of a check)
 */
export function MoneyCell({ v, none, title, tint }: { v: number | null; none?: string; title?: string; tint?: string }) {
  return v === null
    ? <td className="num pl-3 text-right text-slate-400" title={none ?? t('Not available from this source')}>--</td>
    : <td className={`num pl-3 text-right ${tint ?? tone(v)}`} title={title}>{signedUsd(v)}</td>;
}
