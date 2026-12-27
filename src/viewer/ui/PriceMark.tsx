/// <reference lib="esnext" />
import { priceMark } from '../../shared/price-mark';
import { t } from '../app/i18n';
import { usd } from '../app/format';

/** a price with its DRIP mark (shared/price-mark.ts); the text stays the direct child, the column width is measured from it */
export function priceCell(price: number | undefined): React.ReactNode {
  const mark = priceMark(price);
  if (!mark) return usd(price);
  return <span className={mark === 'strong' ? 'font-semibold text-brand-strong' : 'text-brand'} data-price-mark={mark}
    title={mark === 'strong'
      ? t('Under $50 a share: one dividend buys a noticeable part of a share. Example: $10 reinvested at $25 is 0.4 share. Use it to find cheap holdings to build up by DRIP')
      : t('From $50 to under $90 a share: still a comfortable DRIP price. Example: $10 reinvested at $80 is 0.125 share. Under $50 is marked stronger')}>{usd(price)}</span>;
}
