/// <reference lib="esnext" />
import { Fragment, cloneElement, type ReactElement } from 'react';

// Even gaps between the columns of a table that spans its card (owner 2026-12-01: "Market cap and Dividends columns are
// close to each other but all other columns have very wide ranges in between, can we do something equally similar"):
// every column as wide as its content (`w-px whitespace-nowrap` added to its cells) and an empty column between each two,
// the spacers share the rest of the width equally. `spread` makes a row of head or body cells so
export function spread(cells: Array<ReactElement<{ className?: string }>>, head = false): React.ReactNode[] {
  return cells.map((c, i) => (
    <Fragment key={i}>
      {i > 0 && (head ? <th aria-hidden="true" className="!p-0" /> : <td aria-hidden="true" className="!p-0" />)}
      {cloneElement(c, { className: `w-px whitespace-nowrap ${c.props.className ?? ''}` })}
    </Fragment>
  ));
}
