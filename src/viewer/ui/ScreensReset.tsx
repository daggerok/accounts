/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { ICON_BUTTON, RefreshIcon } from './icons';

// The ↺ button in the head of the 🔍 panel, between the AND | OR switch and ✕ (owner 2026-12-18): one press takes every selected
// screen out at once. Always shown, grey and off with nothing selected (rules in app/screens.ts canResetPills)
export function ScreensReset({ enabled, onReset }: { enabled: boolean; onReset: () => void }) {
  const hint = t('Clear the selected screens');
  return <button type="button" className={ICON_BUTTON} disabled={!enabled} title={hint} aria-label={hint} onClick={onReset} data-screens-reset><RefreshIcon /></button>;
}
