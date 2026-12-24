/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { ExportIcon } from './icons';
import { ToolButton } from './ToolButton';

// The Export button of a page head (Closed, Categories): the rows of the table as a CSV file
export const ExportButton = ({ onClick, name }: { onClick: () => void; name: string }) => (
  <ToolButton name={`${name}-export`} icon={<ExportIcon />} label={t('Export: the rows on the screen as a CSV file')} onClick={onClick} />
);
