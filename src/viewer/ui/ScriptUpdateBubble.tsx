import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../app/i18n';
import { bubbleSpot } from '../app/update-bubble';
import { isOlder } from '../app/version';
import { Z } from './layers';

/** the element the arrow points at: 👀 when it is drawn, ☰ on a phone where the buttons are folded away */
function anchorOf(): HTMLElement | null {
  const shown = (el: HTMLElement | null) => !!el && el.getBoundingClientRect().width > 0 && !el.closest('[inert]');
  const eye = document.querySelector<HTMLElement>('[data-watch]');
  if (shown(eye)) return eye;
  const menu = document.querySelector<HTMLElement>('[data-menu-toggle]');
  return shown(menu) ? menu : null;
}

/**
 * A newer script than the installed one (owner 2026-12-05: "a message from eye ... that there are new version of script
 * is available and it should stay visible util we install it"): a bubble under the navbar with its arrow at 👀, no ✕.
 * It goes away once the page sees the new version: Tampermonkey puts it on the page at the next load. The 🔔 popups
 * start below it (--notices-top on the navbar box, ui/Notices.tsx)
 */
export function ScriptUpdateBubble({ installed, served }: { installed: string | null; served: string }) {
  const due = isOlder(installed, served);
  const ref = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState(() => bubbleSpot({ boxLeft: 0, boxWidth: 0, bubbleWidth: 0, anchor: null }));
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.offsetParent instanceof HTMLElement ? el.offsetParent : null;
    if (!due || !el || !box) return undefined;
    const place = () => {
      const b = box.getBoundingClientRect();
      const a = anchorOf()?.getBoundingClientRect();
      const next = bubbleSpot({ boxLeft: b.left, boxWidth: b.width, bubbleWidth: el.offsetWidth, anchor: a ? { left: a.left, width: a.width } : null });
      setSpot((s) => (s.right === next.right && s.arrow === next.arrow ? s : next));
      box.style.setProperty('--notices-top', `${el.offsetTop + el.offsetHeight + 8}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box);
    ro.observe(el);
    window.addEventListener('resize', place);
    // ☰ opening or closing the phone buttons moves 👀 in or out of view
    const menu = new MutationObserver(place);
    const nav = document.getElementById('nav-buttons');
    if (nav) menu.observe(nav, { attributes: true, attributeFilter: ['class', 'inert'] });
    return () => { ro.disconnect(); menu.disconnect(); window.removeEventListener('resize', place); box.style.removeProperty('--notices-top'); };
  }, [due]);
  if (!due) return null;
  return (
    <div ref={ref} role="status" data-script-update={served}
      className={`absolute top-full ${Z.over} mt-2 w-[min(20rem,100%)] rounded-2xl border border-blue-300 bg-white px-4 py-3 text-sm text-slate-700 shadow-lg dark:border-blue-500/50 dark:bg-slate-900 dark:text-slate-200`}
      style={{ right: spot.right }}>
      <span aria-hidden="true" className="absolute -top-[7px] h-3 w-3 rotate-45 border-l border-t border-blue-300 bg-white dark:border-blue-500/50 dark:bg-slate-900" style={{ right: spot.arrow - 6 }} />
      <p className="m-0 font-semibold text-slate-900 dark:text-white">{t('Script {version} is out', { version: served })}</p>
      <p className="m-0 mt-1">{t('Installed: {installed}. Install the new one, then reload this page: this message stays until then', { installed: installed ?? '' })}</p>
      <a href="./accounts-sync.user.js" data-update-hint className="mt-2 inline-block rounded-full border border-blue-300 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300">{t('Install {version}', { version: served })}</a>
    </div>
  );
}
