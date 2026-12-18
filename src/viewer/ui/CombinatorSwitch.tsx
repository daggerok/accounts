import { t } from '../app/i18n';
import { Pills } from './Pills';

const COMBINATORS = ['AND', 'OR'] as const;
export type Combinator = (typeof COMBINATORS)[number];

// The AND | OR switch: one component for a group of the builder (ui/GroupCard.tsx) and for the screens selected
// together (ui/ScreenPills.tsx); `hint` is its tooltip and label
export function CombinatorSwitch({ value, onChange, hint = t('AND: every rule of the group must pass. OR: at least one') }: { value: Combinator; onChange: (c: Combinator) => void; hint?: string }) {
  return (
    <span title={hint} data-combinator>
      <Pills<Combinator> items={COMBINATORS} value={value} label={hint} labelOf={(c) => (c === 'AND' ? t('AND') : t('OR'))} onChange={onChange} />
    </span>
  );
}
