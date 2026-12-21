/// <reference lib="esnext" />
import type { Slice } from '../app/derive';
import { t } from '../app/i18n';
import { Donut } from './Donut';

// the Other slice of what is not of the card's kind (`outside`) says Other in the page's language
export const named = (slices: Slice[]): Slice[] => slices.map((s) => (s.outside ? { ...s, name: t('Other') } : s));

// The donut of the holdings with its legend, the one the Allocation card and the Categories page draw (and the page of
// Diversification later): slices of a cut of the portfolio, the Other slice named in the page's language
export const HoldingsDonut = ({ slices, big }: { slices: Slice[]; big?: boolean }) => <Donut slices={named(slices)} otherName={t('Other')} big={big} />;
