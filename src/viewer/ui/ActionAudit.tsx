/// <reference lib="esnext" />
import { useEffect, useMemo, useState } from 'react';
import { agoText, type ActionEntry, type ActionResult } from '../../shared/action-log';
import type { TypedColumn } from '../../shared/typed-columns';
import { actionLog, auditRows, scopeName } from '../app/action-audit';
import { t, tMessage } from '../app/i18n';
import type { ScopeNode } from '../app/scope-tree';
import type { HeadColumn } from './TypedHead';
import { ZoomTable } from './ZoomTable';
import { useStore } from './useStore';
import { two } from '../../shared/dates';

// The audit of the script's actions, the last section of ⚙️ Settings (app/action-audit.ts): one row per action and
// account, the newest first (owner 2026-12-07: "by default sorted desc by time"), with the same sort and filters as
// every table. "Ago" counts up every second while the section is open; new results come in as the script writes them
const RESULT_WORDS = (): Record<ActionResult, string> => ({ ok: t('success'), warning: t('warning'), failed: t('failed') });
// not a gain or a loss (memory color-meaning-accounts): ok in the theme color, a warning amber, a failure red
const RESULT_COLOR: Record<ActionResult, string> = { ok: 'var(--brand)', warning: 'var(--warn)', failed: 'var(--loss)' };
/** the local time of a result: 2026-12-07 15:04:05 (a date and time filter reads it) */
const whenText = (at: number): string => { const d = new Date(at); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };

export function ActionAudit({ tree, ticked, open }: { tree: ScopeNode | null; ticked: readonly string[]; open: boolean }) {
  const log = useStore(actionLog);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open]);
  const rows = useMemo(() => auditRows(log, ticked), [log, ticked]);
  const words = RESULT_WORDS();
  const cols: (TypedColumn<ActionEntry> & HeadColumn)[] = [
    { key: 'when', label: t('When'), text: (r) => whenText(r.at), value: (r) => r.at },
    { key: 'ago', label: t('Ago'), hint: t('Minutes:seconds since it ran; the filter counts seconds'), text: (r) => agoText(now - r.at), value: (r) => Math.round((now - r.at) / 1000), type: 'number', right: true },
    { key: 'page', label: t('Page'), text: (r) => tMessage(r.page) },
    { key: 'action', label: t('Function'), text: (r) => tMessage(r.action) },
    { key: 'scope', label: t('Account'), text: (r) => scopeName(r.scope, tree) },
    { key: 'result', label: t('Result'), choices: [words.ok, words.warning, words.failed], text: (r) => words[r.result] },
    { key: 'details', label: t('Details'), text: (r) => tMessage(r.details) || '--' },
  ];
  if (!Object.keys(log).length) return <p className="text-muted">{t('Nothing yet: the script writes here what it does on the Fidelity and ADP pages.')}</p>;
  return (
    <ZoomTable cols={cols} rows={rows} name="action-audit" sort={{ key: 'when', dir: -1 }} className="w-full text-sm"
      row={(r) => (
        <tr key={`${r.action}|${r.scope}`} data-row-key={`${r.action}|${r.scope}`} className="border-t border-slate-100 align-top dark:border-slate-800 [&>td]:px-2 [&>td]:py-1.5">
          <td className="num whitespace-nowrap">{whenText(r.at)}</td>
          <td className="num whitespace-nowrap text-right">{agoText(now - r.at)}</td>
          <td className="whitespace-nowrap">{tMessage(r.page)}</td>
          <td>{tMessage(r.action)}</td>
          <td className="whitespace-nowrap">{scopeName(r.scope, tree)}</td>
          <td className="whitespace-nowrap font-medium" style={{ color: RESULT_COLOR[r.result] }}>{words[r.result]}</td>
          <td className="min-w-[16rem] whitespace-pre-line break-words text-slate-600 dark:text-slate-300">{tMessage(r.details) || '--'}</td>
        </tr>
      )} />
  );
}
