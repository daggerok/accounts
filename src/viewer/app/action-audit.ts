/// <reference lib="esnext" />
// The audit of the script's actions in ⚙️ Settings (shared/action-log.ts; owner 2026-12-07: "audit table ... in the
// settings in expanded view below everything else so we could do investigation"). The script posts its log on hello and
// at every change (`accounts:action-log`), so the table follows in real time; nothing is stored by the viewer. It follows
// the ticked boxes of the navbar (owner: "use all our checkboxes in navbar ... so we will see what is going on for
// selected checkboxes which will include accounts as well")
import { SCOPE_401K, SCOPE_ADP, SCOPE_FIDELITY, SCOPE_PAY, actionRows, inScope, type ActionEntry, type ActionLog } from '../../shared/action-log';
import { createStore } from '../../shared/store';
import { maskAccount } from './format';
import { t } from './i18n';
import { nodeOf, type ScopeNode } from './scope-tree';

/** the script's log as it last came over the bridge */
export const actionLog = createStore<ActionLog>({});

/** the entries for the ticked boxes (none ticked: all), the newest first */
export const auditRows = (log: ActionLog, ticked: readonly string[]): ActionEntry[] => actionRows(log).filter((e) => inScope(e.scope, ticked));

/**
 * What an entry is about in words: a Fidelity account by its name and the last 4 of its number (the tree names it once
 * read; before that the number alone), the 401k, the pay, or a whole source
 */
export function scopeName(scope: string, tree: ScopeNode | null): string {
  const n = tree ? nodeOf(tree, scope) : null;
  if (scope.startsWith(`${SCOPE_FIDELITY}:`)) {
    const tail = maskAccount(scope.slice(SCOPE_FIDELITY.length + 1));
    return n ? `${n.name} ${tail}` : tail;
  }
  if (scope === SCOPE_401K) return t('ADP 401k');
  if (scope === SCOPE_PAY) return t('ADP Workforce');
  if (scope === SCOPE_FIDELITY) return t('Fidelity');
  if (scope === SCOPE_ADP) return t('ADP');
  return scope || '--';
}
