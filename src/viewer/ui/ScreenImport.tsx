/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import { t } from '../app/i18n';
import { parseShare, type SharedScreen } from '../app/screen-share';
import { MenuButton } from './MenuButton';
import { ImportIcon } from './icons';

// Import on top of the Screens panel (plan composable-screener, step 5): a screen as JSON from the clipboard or a file. What
// parseShare cannot read changes nothing and shows one line, drawn under the button out of the head's flow so the head keeps its height and Import its place
export function ScreenImport({ onImport }: { onImport: (s: SharedScreen) => void }) {
  const [bad, setBad] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const take = (text: string) => {
    const s = parseShare(text.trim());
    setBad(s === null);
    if (s) onImport(s);
  };
  const pick = async (key: string) => {
    if (key === 'file') { picker.current?.click(); return; }
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { /* the browser refused: nothing to read */ }
    take(text);
  };
  return (
    <div className="relative flex flex-none" data-screen-import>
      <MenuButton name="screen-import" icon={<ImportIcon />} title={t('Import a screen from JSON: from the clipboard or from a file. It comes first in the list until you save or dismiss it')}
        items={[{ key: 'paste', label: t('Paste JSON') }, { key: 'file', label: t('File') }]} onPick={(k) => void pick(k)} />
      <input ref={picker} type="file" accept=".json,application/json" className="hidden" data-import-file
        onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) take(await f.text()); }} />
      {bad && <p className="absolute right-0 top-full z-10 mt-px whitespace-nowrap text-2xs leading-none text-red-600 dark:text-red-400" role="status" data-import-error>{t('This is not a screen file')}</p>}
    </div>
  );
}
