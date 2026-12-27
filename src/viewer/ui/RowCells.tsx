import { Fragment } from 'react';

/** The cells of a row drawn by hand, in the order of the columns shown (ui/usePhoneOrder.ts), so they always stand under their heads */
export const RowCells = ({ cols, cells }: { cols: readonly { key: string }[]; cells: Record<string, React.ReactNode> }) => <>{cols.map((c) => <Fragment key={c.key}>{cells[c.key]}</Fragment>)}</>;
