/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { FilterGroupNode } from '../../shared/filter-tree';
import type { Kind } from '../app/derive';
import { lang, t } from '../app/i18n';
import { countTree, noDataLines, screenUniverse } from '../app/screen-universe';
import { columnLabel } from './position-cols';
import { useStore } from './useStore';

// How many securities a screen lists (plan composable-screener, step 1): counted on the rows Positions publishes
// (app/screen-universe.ts), so exactly the rows of the table, narrowed by the Funds and Stocks of the Positions head card
// (`kind`, pref positionsOf). The rows a rule could not check are "no data: N", their symbols and missing data in the tooltip.
// While another page is shown there is nothing to count on, and the line says so (owner 2026-12-16: it stays Positions-only)
export function MatchCounter({ tree, kind }: { tree: FilterGroupNode; kind: Kind }) {
  const u = useStore(screenUniverse);
  const language = useStore(lang); // the column titles of the missing data follow the language
  const count = useMemo(() => (u ? countTree(tree, u, columnLabel, kind) : null), [tree, u, kind, language]);
  if (!count) return <div className="text-xs text-muted" data-matches>{t('Matches: open Positions to count')}</div>;
  const noData = [t('No data: a rule could not be checked, so neither it nor its ! lists the security')]
    .concat(noDataLines(count, (n) => t('and {n} more', { n }))).join('\n');
  return (
    <div className="text-xs text-muted" data-matches>
      <span title={t('How many securities of the shown accounts this screen lists, of all it looked at. Funds and Stocks in the card on top of Positions narrow both numbers')} data-count>
        {t('Matches: {n} / {total}', { n: count.matched, total: count.total })}
      </span>
      {count.noData.length > 0 && (
        <>
          {' - '}
          <span tabIndex={0} className="cursor-help underline decoration-dotted underline-offset-2" title={noData} data-no-data>
            {t('no data: {n}', { n: count.noData.length })}
          </span>
        </>
      )}
    </div>
  );
}
