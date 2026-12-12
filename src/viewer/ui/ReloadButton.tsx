/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import type { ReadResult } from '../app/compounders-feed';
import { readTime } from '../app/format';
import { lang, t, type Lang } from '../app/i18n';
import type { Store } from '../../shared/store';
import { useStore } from './useStore';

// ↻ and the words of what it reads again now: Load from the sheet in Get started, the compounder data in the columns window
// (owner 2026-12-12). One look for every "read this again" button of the app; `name` marks it for the checks (data-reload).
// `reading` (a read is running): the label says Reading... and the button is off; `note`: a short line next to it
export const ReloadButton = ({ label, onClick, disabled, title, name, reading, note }: { label: string; onClick: () => void; disabled?: boolean; title?: string; name?: string; reading?: boolean; note?: string | null }) => (
  <span className="inline-flex items-center gap-2">
    <button type="button" className="btn sm" disabled={disabled || reading} title={title} onClick={onClick} data-reload={name}>↻ {reading ? t('Reading...') : label}</button>
    {note && <span className="text-xs text-slate-500 dark:text-slate-400" role="status" data-reload-note={name}>{note}</span>}
  </span>
);

/** The words of a forced read's result: nothing before one, else up to date, updated (both with the data's time) or not reached */
export function readNote(r: ReadResult | null, language: Lang): string | null {
  if (!r) return null;
  const date = r.generatedAt ? readTime(r.generatedAt, language) : '';
  if (r.kind === 'failed') return t('Could not reach the repository, showing the saved copy');
  return r.kind === 'same' ? t('Up to date, data from {date}', { date }) : t('Updated, new data from {date}', { date });
}

export const NOTE_MS = 8000;
/** The note of the last forced read of a feed: shown for NOTE_MS, gone at the next click (the feed clears its result then) */
export function useReadNote(result: Store<ReadResult | null>, ms: number = NOTE_MS): string | null {
  const r = useStore(result);
  const language = useStore(lang);
  const [gone, setGone] = useState<ReadResult | null>(null);
  useEffect(() => {
    if (!r) return undefined;
    const id = setTimeout(() => setGone(r), ms);
    return () => clearTimeout(id);
  }, [r, ms]);
  return r && r !== gone ? readNote(r, language) : null;
}
