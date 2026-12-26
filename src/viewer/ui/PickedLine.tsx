/// <reference lib="esnext" />
import { Fragment } from 'react';
import { t } from '../app/i18n';
import { chipNote, screenLabel, type Screen, type ScreenOp } from '../app/screens';
import { EdgeScrollRow } from './EdgeScrollRow';
import { RemoveChip } from './RemoveChip';

// The selected screens under the field of the 🔍 panel, in one line that never wraps and keeps its height when empty, so a click on
// a row does not move the list under the pointer; the words AND or OR between the chips say how they join. `last`: the one added
// last, brought into view; taking one out does not scroll the line
export function PickedLine({ picked, op, last, onRemove }: { picked: readonly Screen[]; op: ScreenOp; last: string | null; onRemove: (s: Screen) => void }) {
  return (
    <div className="flex h-8 min-w-0 items-center" data-picked-line>
      {picked.length === 0 ? <span className="line-clamp-2 text-xs text-muted">{t('Click the filters you need; click again to take one out')}</span> : (
        <EdgeScrollRow label={t('Selected screens')} prevLabel={t('Previous screens')} nextLabel={t('Next screens')} items="[data-picked]" reveal={last ? `[data-picked="${last}"]` : undefined} revealKey={last ?? ''} className="w-full">
          {picked.map((s, i) => (
            <Fragment key={s.id}>
              {i > 0 && <span aria-hidden className="flex-none text-[10px] font-semibold text-muted" data-join>{op}</span>}
              <span className="flex flex-none" data-picked={s.id}><RemoveChip label={screenLabel(s)} note={chipNote(s)} removeLabel={t('Take out {name}', { name: screenLabel(s) })} onRemove={() => onRemove(s)} /></span>
            </Fragment>
          ))}
        </EdgeScrollRow>
      )}
    </div>
  );
}
