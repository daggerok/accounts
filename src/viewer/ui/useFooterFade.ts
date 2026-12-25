/// <reference lib="esnext" />
import { useEffect, useRef, type RefObject } from 'react';
import { moreBelow, scrolledUnder } from '../app/footer-fade';

/**
 * Marks the footer with data-more while the page's scrolling box has more below, which shows the fade above it
 * (index.css .footer-fade). The mark is set on the element itself, so a scroll draws nothing again. `drawn` changes when
 * the box gets other content, so its new parts are watched for their height. `top` is the panel stuck to the top of the
 * box (the tabs): marked with data-under while the page goes under it, which shows the same fade below it (.tabs-fade)
 */
export function useFooterFade(box: RefObject<HTMLElement | null>, drawn: string, top: RefObject<HTMLElement | null> | null): RefObject<HTMLElement | null> {
  const footer = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const read = () => {
      footer.current?.toggleAttribute('data-more', moreBelow(el.scrollTop, el.clientHeight, el.scrollHeight));
      top?.current?.toggleAttribute('data-under', scrolledUnder(el.scrollTop));
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    ro?.observe(el);
    for (const child of Array.from(el.children)) ro?.observe(child);
    return () => { el.removeEventListener('scroll', read); ro?.disconnect(); top?.current?.removeAttribute('data-under'); };
  }, [box, drawn, top]);
  return footer;
}
