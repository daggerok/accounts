/// <reference lib="esnext" />
// What the own-screens sync says: only a failure, titled "... failed" with the error under it (repo notification rules); a lost
// sign-in is already shown by the cloud button and the same failure again stays quiet. Words are keys of i18n/ru.ts
import type { Word } from '../../shared/notice-words';
import { noticeOf, pushNotice } from '../../shared/notice';
import { notices, notifyOn } from './data';
import { noteOwn } from './notice-logs';
import type { ScreensResult } from './screens-sync';

export const screensFailed = (error: string): Word[] => [{ key: 'Screens sheet update failed' }, { key: '{error}', params: { error: error.slice(0, 200) } }];

let lastFailure = '';
export function announceScreens(r: ScreensResult): void {
  if (r.kind !== 'failed') { lastFailure = ''; return; }
  if (r.signIn || r.error === lastFailure) return;
  lastFailure = r.error;
  const n = noticeOf('error', screensFailed(r.error), Date.now());
  noteOwn(n);
  if (notifyOn.get()) notices.set(pushNotice(notices.get(), n));
}
