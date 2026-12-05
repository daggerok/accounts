/// <reference lib="esnext" />
// What the notifications map shows (app/notice-catalog.ts filterRows), kept in the prefs like every page's own choice
export type NoticeFilter = 'all' | 'error' | 'warning' | 'seen';
export const NOTICE_FILTERS: readonly NoticeFilter[] = ['all', 'error', 'warning', 'seen'];
export const asNoticeFilter = (v: unknown): NoticeFilter => ((NOTICE_FILTERS as readonly unknown[]).indexOf(v) >= 0 ? (v as NoticeFilter) : 'all');
