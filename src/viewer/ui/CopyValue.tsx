/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { t } from '../app/i18n';
import { copyText } from './MaskedField';

// A number that copies itself on a click (owner 2026-12-07: DRIP and DRIP $, "I should click somewhere and value will be
// copied"): the clipboard takes `copy`, only the value (format.ts clipNumber), and the number lights in the brand colour
// for a moment, its width never changes
export function CopyValue({ copy, className = '', children }: { copy: string; className?: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onClick = async (): Promise<void> => {
    if (!(await copyText(copy))) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1200);
  };
  return (
    <button type="button" className={`copy-value ${copied ? 'copied' : className}`} title={copied ? t('Copied') : t('Click to copy {value}', { value: copy })}
      onClick={(e) => { e.stopPropagation(); void onClick(); }} data-copy-value>{children}</button>
  );
}
