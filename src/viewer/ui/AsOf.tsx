/// <reference lib="esnext" />
import { HintButton } from './HintButton';
import { useMedia } from './useMedia';
import { NO_HOVER_QUERY } from '../app/tap-link';

/**
 * "As of" of the tabs panel. Its tooltip says why it is amber and, with more than one source, each one's own date. A
 * mouse reads the browser's `title`; a touch screen never shows one, so there a tap opens the drawn tooltip, like a card
 * title's (ui/HintButton.tsx)
 */
export function AsOf({ text, tip, late }: { text: string; tip?: string; late: boolean }) {
  const touch = useMedia(NO_HOVER_QUERY);
  const look = `text-xs leading-none ${late ? 'text-warn' : 'text-muted'}`;
  if (!touch || !tip) return <span className={look} data-scope-title data-late={late || undefined} title={tip}>{text}</span>;
  return <HintButton hint={tip} width={288} tipData={{ 'data-asof-tip': true }} className={`hit [--hit-y:12px] ${look}`} data-scope-title data-late={late || undefined}>{text}</HintButton>;
}
