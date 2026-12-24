/// <reference lib="esnext" />
import type { Slice } from '../app/derive';
import { NO_CURRENCY } from '../app/growth-map';
import { t } from '../app/i18n';
import { BONDS, NOT_EXPANDED, REST } from '../app/xray';
import { Donut } from './Donut';

/** the names a cut makes up itself, in the page's language; a sector or a security type stays as it is */
export const builtName = (name: string): string => (name === 'Funds' ? t('Funds') : name === 'Other' ? t('Other') : name === 'Cash' ? t('Cash') : name === BONDS ? t('Bonds') : name === REST ? t('Rest of expanded funds') : name === NOT_EXPANDED ? t('Funds not expanded') : name === NO_CURRENCY ? t('No currency given') : name);
export const named = (slices: Slice[]): Slice[] => slices.map((s) => ({ ...s, name: builtName(s.name) }));

// The donut of the holdings with its legend, the one the Allocation card and the Categories page draw (and the page of
// Diversification later): slices of a cut of the portfolio, the made-up names in the page's language
export const HoldingsDonut = ({ slices, big }: { slices: Slice[]; big?: boolean }) => <Donut slices={named(slices)} otherName={t('Other')} big={big} />;
