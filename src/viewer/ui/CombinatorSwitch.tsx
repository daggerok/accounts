import { t } from '../app/i18n';
import { Pills } from './Pills';

const COMBINATORS = ['AND', 'OR'] as const;
export type Combinator = (typeof COMBINATORS)[number];

// The ALL (AND) | ANY (OR) switch: one component for a group of the builder (ui/GroupCard.tsx) and for the screens selected
// together (ui/ScreenPills.tsx); `hint` is its tooltip and label
export function CombinatorSwitch({ value, onChange, hint = t('ALL (AND): every rule of the group must pass. ANY (OR): at least one') }: { value: Combinator; onChange: (c: Combinator) => void; hint?: string }) {
  return (
    <span title={hint} data-combinator>
      <Pills<Combinator> items={COMBINATORS} value={value} label={hint} labelOf={(c) => (c === 'AND' ? t('ALL (AND)') : t('ANY (OR)'))} onChange={onChange} />
    </span>
  );
}
