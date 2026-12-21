/// <reference lib="esnext" />
import { Children, isValidElement, useSyncExternalStore } from 'react';
import { columnCountFor, COLUMN_ENDS, summaryColumns, type ColumnCount, type ColumnEnds } from '../app/summary-columns';

// The Summary's cards in columns fixed by the card's id and the width alone (app/summary-columns.ts): no height decides
// where a card stands, so switching the Upcoming pill or an Allocation tab moves nothing between columns (owner
// 2026-12-21). `Placed` names a card's id for the columns; a child that is not a Placed element is left out.
export function Placed({ children }: { id: string; children: React.ReactNode }) {
  return <>{children}</>;
}

const subscribe = (cb: () => void) => { window.addEventListener('resize', cb); return () => window.removeEventListener('resize', cb); };

export function SummaryColumns({ children, ends = COLUMN_ENDS, page = 'summary' }: { children: React.ReactNode; ends?: ColumnEnds; page?: string }) {
  const count = useSyncExternalStore<ColumnCount>(subscribe, () => columnCountFor(window.innerWidth), () => 3);
  const placed = Children.toArray(children).filter(isValidElement).filter((c) => c.type === Placed) as React.ReactElement<{ id: string; children: React.ReactNode }>[];
  const byId = new Map(placed.map((c) => [c.props.id, c] as const));
  const cols = summaryColumns(placed.map((c) => c.props.id), count, ends);
  // the space between cards equals the space from the screen edge to the navbar: 16 px, 24 px from lg (owner 2026-11-24);
  // the last card of a column keeps its bottom padding, the negative margin of this box takes it back, so the page ends at
  // the cards and the footer alone is the gap under them
  return (
    <div className="-mb-4 flex gap-4 lg:-mb-6 lg:gap-6" {...{ [`data-${page}`]: '' }}>
      {cols.map((ids, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col" data-summary-column={i}>
          {ids.map((id) => <div key={id} className="contents">{byId.get(id)}</div>)}
        </div>
      ))}
    </div>
  );
}
