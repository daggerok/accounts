/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { DRIPS_COLUMNS, dripsScreen, screenApplied, sortWord } from '../app/screens';
import { animate } from './animate';
import { SCREENS_PANEL } from './IconButtons';
import { KindFilter } from './KindFilter';
import { columnLabel } from './position-cols';
import { ScreenRow } from './ScreenRow';
import { SlidePanel } from './SlidePanel';
import { usePrefs } from './useStore';

// 🔍 Screens (owner 2026-12-14: "here we will be placing our preconfigured filters and screeners ... start and then add
// with small steps"): a panel that slides down under the tabs panel from 🔍 and back up on 🔍, ✕, Esc or a press on the
// page. Funds and Stocks, both on by default, the pills of the Summary cards (owner 2026-12-14), saved per browser as
// `screensOf`; under them the list of ready screens, each opening its details (ui/ScreenRow.tsx)
export function ScreensPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pr = usePrefs('screensOf');
  const view = usePrefs('tab', 'search', 'filters', 'sort', 'hidden');
  const drips = dripsScreen([]);
  const details = [
    { label: t('Filters'), value: Object.keys(drips.filters).map((k) => `${columnLabel(k)} ${drips.filters[k]}`).join(', ') },
    { label: t('Sort'), value: `${columnLabel(drips.sort.key)} ${sortWord(drips.sort.dir)}` },
    { label: t('Columns shown'), value: DRIPS_COLUMNS.map(columnLabel).join(', ') },
  ];
  return (
    <SlidePanel id={SCREENS_PANEL} open={open} title={`🔍 ${t('Screens')}`} onClose={onClose}
      tools={<KindFilter value={pr.screensOf} label={t('Screens of')} onChange={(v) => animate(() => setPrefs({ screensOf: v }))} />}>
      <ul aria-label={t('Screens')}>
        <ScreenRow id="drips" name={t('DRIPs')} hint={t('DRIPs: shares with a dividend and DRIP $ above 0, smallest DRIP $ first')} details={details}
          applied={screenApplied(drips, view, DRIPS_COLUMNS)} onApply={() => { animate(() => setPrefs(dripsScreen(prefs.get().hidden))); onClose(); }} />
      </ul>
    </SlidePanel>
  );
}
