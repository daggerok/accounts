/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { animate } from './animate';
import { SCREENS_PANEL } from './IconButtons';
import { KindFilter } from './KindFilter';
import { SlidePanel } from './SlidePanel';
import { usePrefs } from './useStore';

// 🔍 Screens (owner 2026-12-14: "here we will be placing our preconfigured filters and screeners ... for now that panel
// will be empty ... start and then add with small steps"): a panel that slides down under the tabs panel from 🔍 and back
// up on 🔍, ✕, Esc or a press on the page. Its first control: Funds and Stocks, both on by default, the pills of the
// Summary cards (owner 2026-12-14), saved per browser as `screensOf`
export function ScreensPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pr = usePrefs('screensOf');
  return (
    <SlidePanel id={SCREENS_PANEL} open={open} title={`🔍 ${t('Screens')}`} onClose={onClose}
      tools={<KindFilter value={pr.screensOf} label={t('Screens of')} onChange={(v) => animate(() => setPrefs({ screensOf: v }))} />} />
  );
}
