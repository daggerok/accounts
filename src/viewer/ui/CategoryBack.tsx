/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { BackIcon } from './icons';
import { ToolButton } from './ToolButton';

// The arrow back to all categories, on both cards of an opened one (owner 2026-12-22)
export const CategoryBack = ({ onBack }: { onBack: () => void }) => <ToolButton name="categories-back" icon={<BackIcon />} label={t('Back')} onClick={onBack} />;
