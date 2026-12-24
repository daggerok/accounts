/// <reference lib="esnext" />
import { noticeAccent, type Notice, type NoticeLevel, type NoticeSite } from '../../shared/notice';
import { lines, type Word } from '../../shared/notice-words';
import { lang, ruPlural, t, tMessage } from '../app/i18n';
import { useStore } from './useStore';

// The parts every notice is drawn with, the 🔔 popups (ui/Notices.tsx) and the notifications map (ui/NoticesMap.tsx)
// alike (rules/reusable-components.md): the level's dot, the site's name in the level's colour, the lines in the app's
// language

/** the dot of a level: the palette's ring for a success, orange for a warning, red for an error (noticeAccent) */
export function NoticeDot({ level }: { level: NoticeLevel }) {
  return <span aria-hidden className="mt-1.5 size-2 flex-none rounded-full" style={{ background: noticeAccent(level) }} data-notice-dot={level} />;
}

/** whom a notice is about (owner 2026-11-30: "we know what they are related to Fidelity or ADP") */
export function NoticeSiteLabel({ site, level }: { site: NoticeSite; level: NoticeLevel }) {
  return <span className="text-2xs font-semibold uppercase tracking-wide" style={{ color: noticeAccent(level) }} data-notice-site={site}>{site === 'adp' ? t('ADP 401k') : 'Fidelity'}</span>;
}

/** sentences -> their lines in the app's language, numbers grouped its way; a notice of plain text is its text */
export function useNoticeLines(): (words: readonly Word[] | null | undefined, n?: Notice) => string[] {
  const language = useStore(lang);
  return (words, n) => (words ? lines(words, (key) => t(key), language === 'ru' ? 'ru-RU' : 'en-US', language === 'ru' ? ruPlural : () => 0, tMessage) : n ? [n.text] : []);
}
