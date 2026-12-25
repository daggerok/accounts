/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { levelsText, scoreClass, type CriteriaEntry, type Locale } from '../../shared/criteria';
import { breakdownOf, type Breakdown, type ComputedKind } from '../../shared/compounder-score';
import { measureText, type CompoundersSource } from '../../shared/compounders';
import { t } from '../app/i18n';
import { finePointer, openingFocus, trapIndex } from '../app/focus';
import { CORNER_BUTTON, CloseIcon } from './icons';
import { Z } from './layers';
import { TickerText } from './TickerText';
import { watchScrollFade } from '../app/scroll-fade';

// The breakdown of a compounder score (owner 2026-12-12: "how to know how they were calculated"): a click on the score, the
// average, the median or the available count of a row opens a small window of that ticker with the nine criteria, their raw
// values, their levels and the sums. The rules (which rows, which numbers) are breakdownOf in shared/compounder-score.ts, this
// only draws. Esc, ✕ or a click outside closes it and the focus goes back to the number that opened it (no ring: app/focus.ts
// trackKeys). The names, tips and formulas are the dataset's own (`meta.defs`, `meta.fields`); a formula given as a plain string (older data) shows the same in both languages

const FOCUSABLE = 'button:not([disabled]),[tabindex]';
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

function Rows({ b, locale }: { b: Breakdown; locale: Locale }) {
  return (
    <ul className="flex flex-col gap-2" data-breakdown-rows>
      {b.rows.map((r) => (
        <li key={r.id} className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700" data-breakdown-row={r.id} data-na={r.level === null ? '' : undefined}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 font-semibold">{r.icon} {r.name[locale]}</span>
            {r.level === null
              ? <span className="text-muted" title={t('no data')} data-level="na">{t('n/a')}</span>
              : <span className="flex items-baseline gap-2 whitespace-nowrap" data-level={r.level}>
                  <span className={scoreClass(r.level)} title={t('The level of the dataset, from -3 to +2')}>{signed(r.level)}</span>
                  <span className="text-muted" title={t('The same level on the scale 0 to 3 that the score adds up')}>{t('scale {n} of 3', { n: r.scaled ?? 0 })}</span>
                </span>}
          </div>
          {r.values.map((v) => (
            <div key={v.id} className="mt-1 text-xs" title={v.formula[locale]} data-breakdown-value={v.id}>
              <span className="text-muted">{v.name[locale]}: </span><b>{measureText(v.value)}</b>
            </div>
          ))}
          <div className="mt-1 text-xs text-muted">{[r.tip[locale], levelsText(r.levels, locale)].filter(Boolean).join('. ')}</div>
          {r.values.some((v) => v.formula[locale]) && <div className="mt-1 text-[11px] text-muted">{r.values.filter((v) => v.formula[locale]).map((v) => `${v.id}: ${v.formula[locale]}`).join('; ')}</div>}
        </li>
      ))}
    </ul>
  );
}

/** the window of one row: the four numbers of the computed columns, then the criteria with their values */
export function ScoreBreakdown({ symbol, entry, src, levelIds, keepNa, locale, onClose }: { symbol: string; entry: CriteriaEntry | undefined; src: CompoundersSource; levelIds: readonly string[]; keepNa: boolean; locale: Locale; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const id = useId();
  const defs = src.defs.filter((d) => levelIds.indexOf(d.id) >= 0);
  const b = breakdownOf(entry, defs, src.measures, keepNa);
  const stat = (n: number | undefined): string => (n === undefined ? t('n/a') : measureText(n));
  useEffect(() => {
    openingFocus(root.current, undefined, finePointer(), close.current)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !root.current) return;
      const list = Array.from(root.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const to = trapIndex(list.length, list.indexOf(document.activeElement as HTMLElement), e.shiftKey);
      if (to !== null) { e.preventDefault(); list[to]!.focus(); }
    };
    // capture: a ⤢ window under this one must not take the same Esc
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return createPortal((
    <div className={`fixed inset-0 ${Z.zoom} flex items-center justify-center p-3`} role="dialog" aria-modal="true" aria-labelledby={id} data-score-breakdown data-chart-zoom>
      <div className="absolute inset-0 bg-slate-950/60" onClick={onClose} />
      <div ref={root} className="card relative flex max-h-full w-full max-w-xl flex-col gap-3 overflow-hidden">
        <div className="flex items-center gap-3">
          <h2 id={id} className="min-w-0 text-lg font-semibold" style={{ color: 'var(--brand)' }}><TickerText symbol={symbol} /> {t('Compounder score')}</h2>
          <button ref={close} type="button" className={`${CORNER_BUTTON} !ml-auto`} title={t('Close')} aria-label={t('Close')} onClick={onClose}><CloseIcon /></button>
        </div>
        <div ref={watchScrollFade} className="scroll-fade flex min-h-0 flex-1 flex-col gap-3 overflow-auto" data-breakdown-body>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-breakdown-stats>
            {([['score', 'Compounder score'], ['average', 'Compounder average'], ['median', 'Compounder median'], ['known', 'Compounder available']] as [ComputedKind, string][]).map(([k, name]) => (
              <div key={k} className="rounded-lg bg-slate-100 px-2 py-1 dark:bg-slate-800" data-stat={k}>
                <div className="text-[11px] text-muted">{t(name)}</div>
                <div className="font-semibold">{k === 'known' ? `${b.stats?.known ?? 0} / ${b.rows.length}` : stat(b.stats?.[k])}</div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted" data-breakdown-mode={keepNa ? 'on' : 'off'}>
            {keepNa
              ? t('N/A is on for this column: only the criteria that have a level count, the others are left out')
              : t('N/A is off for this column: all {n} criteria count and a criterion without data counts as 0', { n: b.rows.length })}
          </p>
          <Rows b={b} locale={locale} />
        </div>
      </div>
    </div>
  ), document.body);
}

/** a computed number of a row that opens its breakdown on a click (the cell of ui/compounder-cols.tsx) */
export function ScoreValue({ text, kind, symbol, entry, src, levelIds, keepNa, locale }: { text: string; kind: ComputedKind; symbol: string; entry: CriteriaEntry | undefined; src: CompoundersSource; levelIds: readonly string[]; keepNa: boolean; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const shut = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  return (
    <>
      <button ref={button} type="button" className="cursor-pointer rounded px-0.5 -mx-0.5 underline decoration-dotted decoration-slate-400 underline-offset-2 outline-none hover:text-brand keys-focus:text-brand"
        title={t('Click to see how the score is calculated')} onClick={(e) => { e.stopPropagation(); setOpen(true); }} data-computed={kind}>{text}</button>
      {open && <ScoreBreakdown symbol={symbol} entry={entry} src={src} levelIds={levelIds} keepNa={keepNa} locale={locale} onClose={shut} />}
    </>
  );
}
