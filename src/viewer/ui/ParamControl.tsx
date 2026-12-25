import { t } from '../app/i18n';
import type { FilterParams } from '../../shared/filter-tree';
import type { ParamDef } from '../app/screen-predicates';
import { Check } from './Check';
import { FIELD_CLASS } from './ColumnSelect';
import { Pills } from './Pills';

const val = (v: string | number | boolean | undefined): string => (v === undefined ? '' : String(v));

/** the pills of a number's presets: `10y` when the unit is y; a preset the data cannot serve yet is greyed with its reason */
const presetLabel = (def: ParamDef, n: number): string => (def.unit === 'y' ? t('{n}y', { n }) : String(n));

// One parameter of a named rule in its line (plan composable-screener, step 3): a number with presets is pills and a number box
// beside them, an optional number a check and a box (off = the key leaves the params), a choice pills, a boolean a check.
// Only draws; `onChange` gets the whole next params of the rule. The hint of the param is the tooltip of its label
export function ParamControl({ def, params, onChange }: { def: ParamDef; params: FilterParams; onChange: (next: FilterParams) => void }) {
  const raw = params[def.key];
  const set = (v: string | number | boolean): void => onChange({ ...params, [def.key]: v });
  const unset = (): void => { const next = { ...params }; delete next[def.key]; onChange(next); };
  const box = (value: number | undefined, disabled: boolean) => (
    <input type="number" className={`${FIELD_CLASS} w-20 !px-2 disabled:opacity-40`} aria-label={def.label} title={def.hint} disabled={disabled} min={def.min} max={def.max} step={def.step}
      value={value === undefined ? '' : value} onChange={(e) => { if (e.target.value.trim() === '') { if (def.kind === 'optional-number') unset(); return; } const n = Number(e.target.value); if (Number.isFinite(n)) set(n); }} />
  );
  const label = <span className="text-slate-600 dark:text-slate-300" title={def.hint}>{def.label}</span>;
  if (def.kind === 'choice') {
    const items = (def.choices ?? []) as string[];
    return (
      <span className="inline-flex items-center gap-1.5" data-param={def.key}>
        {label}
        <Pills<string> items={items} value={val(raw === undefined ? def.default ?? undefined : raw)} label={def.label} labelOf={def.choiceLabel ?? ((v) => v)} onChange={set} disabledOf={(v) => def.offReason?.(v) ?? null} />
      </span>
    );
  }
  if (def.kind === 'boolean') {
    return (
      <label className="inline-flex items-center gap-1.5" data-param={def.key} title={def.hint}>
        <Check bare checked={raw === true} label={def.label} onChange={() => set(raw !== true)} />
        <span className="text-slate-600 dark:text-slate-300">{def.label}</span>
      </label>
    );
  }
  if (def.kind === 'optional-number') {
    const isOn = typeof raw === 'number';
    return (
      <span className="inline-flex items-center gap-1.5" data-param={def.key} title={def.hint}>
        <Check bare checked={isOn} label={def.label} onChange={() => (isOn ? unset() : set(def.onValue ?? 0))} />
        <span className="text-slate-600 dark:text-slate-300">{def.label}</span>
        {box(isOn ? (raw as number) : undefined, !isOn)}
      </span>
    );
  }
  const n = typeof raw === 'number' ? raw : typeof def.default === 'number' ? def.default : undefined;
  return (
    <span className="inline-flex items-center gap-1.5" data-param={def.key}>
      {label}
      {def.presets && (
        <Pills<string> items={def.presets.map(String)} value={n === undefined ? '' : String(n)} label={def.label} labelOf={(v) => presetLabel(def, Number(v))}
          onChange={(v) => set(Number(v))} disabledOf={(v) => def.offReason?.(Number(v)) ?? null} />
      )}
      {box(n, false)}
    </span>
  );
}
