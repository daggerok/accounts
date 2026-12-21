/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { roundClass } from './Pills';

// A label between two arrows (rules/reusable-components.md): the period and the month of the Dividend calendar. An arrow
// at the end of its range is disabled, not hidden, so the label never moves
export function Stepper({ label, onStep, canBack = true, canNext = true, name, className = '' }: { label: React.ReactNode; onStep: (n: -1 | 1) => void; canBack?: boolean; canNext?: boolean; name: string; className?: string }) {
  const arrow = (n: -1 | 1, can: boolean, title: string, icon: React.ReactNode) => (
    <button type="button" className={`${roundClass(false)} disabled:cursor-not-allowed disabled:opacity-40`} disabled={!can} title={title} aria-label={title} onClick={() => onStep(n)} data-step={n < 0 ? 'back' : 'next'}>{icon}</button>
  );
  return (
    <div className={`flex items-center gap-2 ${className}`} data-stepper={name}>
      {arrow(-1, canBack, t('Previous'), <ChevronLeftIcon />)}
      <span className="min-w-28 text-center text-sm font-medium" aria-live="polite">{label}</span>
      {arrow(1, canNext, t('Next'), <ChevronRightIcon />)}
    </div>
  );
}
