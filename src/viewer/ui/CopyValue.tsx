/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { useCopied } from './useCopied';

// A number that copies itself on a click (owner 2026-12-07: DRIP and DRIP $, "I should click somewhere and value will be
// copied"): the clipboard takes `copy`, only the value (format.ts clipNumber), and the number lights in the brand colour
// for a moment, its width never changes
export function CopyValue({ copy, className = '', children }: { copy: string; className?: string; children: React.ReactNode }) {
  const [copied, doCopy] = useCopied(1200);
  return (
    <button type="button" className={`copy-value ${copied ? 'copied' : className}`} title={copied ? t('Copied') : t('Click to copy {value}', { value: copy })}
      onClick={(e) => { e.stopPropagation(); void doCopy(copy); }} data-copy-value>{children}</button>
  );
}
