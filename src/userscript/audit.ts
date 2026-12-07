/// <reference lib="esnext" />
// The script writes down what it did (owner 2026-12-07: an audit "of lastly scripts actions result" in ⚙️ Settings,
// shared/action-log.ts): every result line of a panel, and a line per account for the reads made account by account.
// Only into its own Tampermonkey storage; the viewer gets it through a message and draws it as it changes
import { ACTION_LOG_KEY, gmGet, gmSet } from './gm';
import { actionOfStatus, parseActionLog, recordAction, type ActionResult } from '../shared/action-log';
import type { Badge } from './badge';

/** writes one result: the same action of the same scope replaces its older one */
export function act(page: string, scope: string, action: string, result: ActionResult, details = ''): void {
  gmSet(ACTION_LOG_KEY, JSON.stringify(recordAction(parseActionLog(gmGet<string | null>(ACTION_LOG_KEY, null)), { page, scope, action, result, details, at: Date.now() })));
}

/**
 * The panel as it was, and each line it shows written down too (a line still at work, "…" at its end, is not). The
 * page is asked at every line: Fidelity moves between its pages without a reload
 */
export function audited(badge: Badge, page: () => string, scope: string): Badge {
  const keep = (line: string) => {
    const a = actionOfStatus(line);
    if (a) act(page(), scope, a.action, a.result, a.details);
  };
  return { ...badge, status(line) { badge.status(line); keep(line); }, sheets(note) { badge.sheets(note); keep(note); } };
}
