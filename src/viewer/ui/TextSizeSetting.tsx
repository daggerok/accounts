/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { DEFAULT_SCALE, SCALE_STEPS, saveTextScale, snapScale, stepScale, textScale } from '../app/text-scale';
import { SettingRow } from './SettingRow';
import { useStore } from './useStore';

/**
 * The text size of the viewer: A-, a slider, A+, the % and a way back to 100% (owner 2026-12-10: "not with + plus or -
 * minus but with slider as well ... combined"). The same control as the fundamentals app's Settings. The steps live in
 * app/text-scale.ts
 */
export function TextSizeSetting() {
  const scale = useStore(textScale);
  const btn = 'tb !h-[26px] !w-auto px-2 text-xs font-semibold';
  return (
    <SettingRow control={
      <div role="group" aria-label={t('Text size')} className="flex flex-none items-center gap-1" data-text-size={scale}>
        <button type="button" className={btn} onClick={() => saveTextScale(stepScale(scale, -1))} disabled={stepScale(scale, -1) === scale}
          title={t('Smaller text')} aria-label={t('Smaller text')}>A-</button>
        <input type="range" min={0} max={SCALE_STEPS.length - 1} step={1} value={SCALE_STEPS.indexOf(snapScale(scale))}
          onChange={(e) => saveTextScale(SCALE_STEPS[Number(e.target.value)] ?? DEFAULT_SCALE)} aria-label={t('Text size')}
          aria-valuetext={`${Math.round(scale * 100)}%`} className="w-24 flex-none" data-text-slider />
        <span className="num w-11 text-center text-xs font-medium" aria-live="polite">{Math.round(scale * 100)}%</span>
        <button type="button" className={btn} onClick={() => saveTextScale(stepScale(scale, 1))} disabled={stepScale(scale, 1) === scale}
          title={t('Larger text')} aria-label={t('Larger text')}>A+</button>
        <button type="button" className={btn} onClick={() => saveTextScale(DEFAULT_SCALE)} disabled={scale === DEFAULT_SCALE}
          title={t('Text size back to 100%')} aria-label={t('Text size back to 100%')}>↺</button>
      </div>
    }>{t('Text size of the whole viewer')}</SettingRow>
  );
}
