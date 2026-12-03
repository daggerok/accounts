/// <reference lib="esnext" />
// Where the 🔔 popups appear (ui/Notices.tsx; owner 2026-12-03: "add config in user preferences for toasts notifications
// location top right (default) bottom right and other 2 for left side"), chosen next to 🔔 in ⚙️ Settings. At the top
// they lie over that end of the navbar, at the bottom in the window's corner above the footer

export type NoticeCorner = 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
export const NOTICE_CORNERS: readonly NoticeCorner[] = ['top-right', 'bottom-right', 'top-left', 'bottom-left'];

/** a saved corner back; anything else is the top right */
export const asNoticeCorner = (v: unknown): NoticeCorner => (NOTICE_CORNERS.indexOf(v as NoticeCorner) >= 0 ? (v as NoticeCorner) : 'top-right');

/** the popups top to bottom from the list kept oldest first: the newest is always the one nearest its corner */
export const noticeOrder = <T>(oldestFirst: readonly T[], corner: NoticeCorner): T[] =>
  (corner === 'bottom-right' || corner === 'bottom-left' ? oldestFirst.slice() : oldestFirst.slice().reverse());

/** the arrow of a corner, its pill in Settings */
export const CORNER_ARROW: Record<NoticeCorner, string> = { 'top-right': '↗', 'bottom-right': '↘', 'top-left': '↖', 'bottom-left': '↙' };
