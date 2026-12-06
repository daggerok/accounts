import { useEffect, useState } from 'react';
import { USERSCRIPT_ATTR, userscriptVersion } from '../app/status';

/**
 * The installed script's version, from the mark it puts on the page (app/status.ts). The script may mark the page after
 * the first draw and before the watcher below starts: it is read once more right after the watcher is on (owner
 * 2026-12-05: "why I see script not on all refreshes but only if I click on home page")
 */
export function useUserscriptVersion(): string | null {
  const [version, setVersion] = useState<string | null>(() => userscriptVersion(document.documentElement));
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setVersion(userscriptVersion(root));
    const obs = new MutationObserver(read);
    obs.observe(root, { attributes: true, attributeFilter: [USERSCRIPT_ATTR] });
    read();
    return () => obs.disconnect();
  }, []);
  return version;
}
