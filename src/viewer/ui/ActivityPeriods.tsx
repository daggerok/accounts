/// <reference lib="esnext" />
import type { ActivityPeriod } from '../app/activity';
import { t } from '../app/i18n';
import { animate } from './animate';
import { Pills } from './Pills';
import { PHONE_QUERY, useMedia } from './useMedia';

// The period pills of both Activity tables, Fidelity and the 401k (owner 2026-12-03: they grow with the history read,
// app/activity.ts activityPeriods); each page keeps its own saved choice, `value` is the period drawn (shownActivityPeriod).
// On a phone the row stays one line (`dense`, the periods rule of owner 2026-11-24: "single line only"): nine pills
// wrapped All onto a second line inside the track at 390 px
export function ActivityPeriods({ periods, value, onChange }: { periods: readonly ActivityPeriod[]; value: ActivityPeriod; onChange: (p: ActivityPeriod) => void }) {
  const phone = useMedia(PHONE_QUERY);
  return (
    <Pills items={periods} value={value} label={t('Activity of the last')} labelOf={(p) => (p === 'All' ? t('All') : p)} className="justify-end" dense={phone}
      onChange={(p) => animate(() => onChange(p))} />
  );
}
