/// <reference lib="esnext" />
import { ExportIcon } from './icons';
import { t } from '../app/i18n';
import { shareFileName, shareJson, shareUrl, type SharedScreen } from '../app/screen-share';
import { saveFile } from '../app/transfer';
import { MenuButton } from './MenuButton';
import { copyText, useCopied } from './useCopied';

const BTN = 'hit rounded-full bg-slate-100 px-3.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

// The share row of an open screen (plan composable-screener, step 5): Copy share URL (the button says Copied for 2 s), the Export
// menu (Copy JSON, File) and, on a screen opened from a link or a file, Dismiss; `children` (Save as, Reset ...) follow on the same line (owner 2026-12-16). Only the rules travel, never a row of data
export function ScreenShareRow({ screen, shared, onDismiss, children }: { screen: SharedScreen; shared: boolean; onDismiss: () => void; children?: React.ReactNode }) {
  const [copied, copy] = useCopied(2000);
  const pick = (key: string) => {
    if (key === 'json') void copyText(shareJson(screen, true));
    else saveFile(shareFileName(screen.name), shareJson(screen, true));
  };
  return (
    <div className="flex flex-wrap items-center gap-2" data-screen-share>
      <button type="button" className={BTN} data-share-url title={t('Copy a link that opens this screen in another browser. The link holds only the rules, never your positions')}
        onClick={() => void copy(shareUrl(screen, location.origin + location.pathname))}>{copied ? t('Copied') : t('Copy share URL')}</button>
      <MenuButton name="screen-export" icon={<ExportIcon />} title={t('Export this screen as JSON: to the clipboard or to a file')}
        items={[{ key: 'json', label: t('Copy JSON') }, { key: 'file', label: t('File') }]} onPick={pick} />
      {shared && <button type="button" className={BTN} data-dismiss title={t('Dismiss: drop the shared screen without saving it')} onClick={onDismiss}>{t('Dismiss')}</button>}
      {children && <div className="contents" data-screen-actions>{children}</div>}
    </div>
  );
}
