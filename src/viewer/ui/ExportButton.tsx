/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { ExportIcon } from './icons';

// The Export button of a page head (Closed, Categories): the rows of the table as a CSV file
export const ExportButton = ({ onClick, name }: { onClick: () => void; name: string }) => (
  <button type="button" className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white" onClick={onClick} title={t('Export: the rows as a CSV file')} {...{ [`data-${name}-export`]: '' }}>
    <span className="h-4 w-4"><ExportIcon /></span>{t('Export')}
  </button>
);
