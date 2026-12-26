import { t } from '../app/i18n';
import { Toggle } from './Toggle';

const COMBINATORS = ['AND', 'OR'] as const;
export type Combinator = (typeof COMBINATORS)[number];

// The AND (only) | OR (any) switch, drawn like the % | $ one (ui/Toggle.tsx; owner 2026-12-18): one component for a group of the
// builder (ui/GroupCard.tsx) and for the screens selected together (ui/ScreensPanel.tsx); `hint` is its tooltip and label.
// `off`: nothing to join yet (fewer than two screens selected): no choice shown, a press changes nothing, `offHint` says why
export function CombinatorSwitch({ value, onChange, off = false, offHint, hint = t('AND (only): every rule of the group must pass. OR (any): at least one') }: { value: Combinator; onChange: (c: Combinator) => void; off?: boolean; offHint?: string; hint?: string }) {
  return (
    <span className="flex" data-combinator={off ? 'off' : value}>
      <Toggle<Combinator> value={off ? null : value} label={hint} cell="px-2.5" disabled={off} hint={offHint} onChange={onChange}
        a={{ value: 'AND', text: t('AND (only)'), title: t('Switch to AND (only): what every one passes') }}
        b={{ value: 'OR', text: t('OR (any)'), title: t('Switch to OR (any): what at least one passes') }} />
    </span>
  );
}
