/// <reference lib="esnext" />
// The two logs the notifications map draws (shared/notice-log.ts): the script's, posted by the bridge on hello and on each
// change (`accounts:notice-log`), and the viewer's own (a blocked window, the cards that glowed), kept in this browser's
// localStorage under the app's prefix. Both are recorded whatever 🔔 says: the switch decides only the popup
import { NOTICE_LOG_KEY, type Notice } from '../../shared/notice';
import { parseNoticeLog, recordNotice, type NoticeLog } from '../../shared/notice-log';
import { createStore } from '../../shared/store';
import { postToScript } from '../../shared/bridge';

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const readOwn = (): NoticeLog => { try { return parseNoticeLog(storage()?.getItem(NOTICE_LOG_KEY) ?? null); } catch { return {}; } };

/** the script's log as it last came over the bridge */
export const scriptNoticeLog = createStore<NoticeLog>({});
/** the viewer's own log */
export const ownNoticeLog = createStore<NoticeLog>(readOwn());

/** a notice the viewer itself made: into its own log, kept in this browser */
export function noteOwn(n: Notice): void {
  const next = recordNotice(ownNoticeLog.get(), n, true);
  ownNoticeLog.set(next);
  try { storage()?.setItem(NOTICE_LOG_KEY, JSON.stringify(next)); } catch { /* private window: this visit only */ }
}

/** Clear map: both logs go, nothing else (the script drops its own on the message) */
export function clearNoticeLogs(): void {
  ownNoticeLog.set({});
  scriptNoticeLog.set({});
  try { storage()?.removeItem(NOTICE_LOG_KEY); } catch { /* private window */ }
  postToScript({ type: 'accounts:notice-log-clear' });
}
