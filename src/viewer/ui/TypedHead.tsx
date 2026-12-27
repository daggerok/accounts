/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState } from 'react';
import { COL_TYPE_CLASSES } from '../../shared/filter-engine';
import { TYPE_HELP, TYPE_LABELS, TYPE_NAMES, TYPE_PLACEHOLDERS, compile, isNumeric, type ColumnType, type Sort } from '../../shared/typed-columns';
import { t } from '../app/i18n';
import { filterTip } from '../app/filter-tip';
import { noHover } from '../app/tap-link';
import { ChoiceFilter } from './ChoiceFilter';
import { Tip } from './Tip';
import { LevelButtons } from './LevelButtons';
import { ColumnHelp } from './ColumnHelp';
import { guideAsk, type GuidePage } from '../app/guide';
import type { ChoiceMatch } from '../../shared/choice-filter';
import { headAlign } from '../app/head-align';
import { rangeHint, rangeRules, type RangeList } from '../../shared/named-ranges';

// The head of every table (owner 2026-11-24: type autodetection, sort and a filter for every column, in Positions and in
// the ⤢ tables, like the investments apps): a row of column names, each a sort button with its ▲ ▼ and the badge of the
// column type (ABC 123 % $ D FRQ; a click sets the next type, Shift+click returns to the detected one), and under it a
// row of filter inputs. The rules are src/shared/typed-columns.ts over the workspace filter engine; this only draws
// `wrap`: a narrow column whose extras may go to a second line (the Positions Symbol column, 120 px)
// `choices`: the values to pick from a list before the column's name (ui/ChoiceFilter.tsx); the picks go into its filter
// text. Without them a text column whose words repeat gets the list found in its rows (TableControl.enums)
// `match`: how a pick of its list matches a cell, the whole cell or one word in it (shared/choice-filter.ts ChoiceMatch)
// `noFilter`: a column with nothing to filter by (an action like Fund.'s ↗): no input under its name
// `center`: the name and the values in the middle of the column (a one-letter column such as F)
// `computed`: a computed column (shared/compounder-score.ts): only Any and the N/A switch, no level buttons, the filter is typed
// `levels`: a criterion column (ui/LevelButtons.tsx): the one-click levels and the N/A switch under its filter; `examples`: the
// filter examples of its tooltip, one a line, in place of the column type's own
// `full`: the column's full name where the head shows a short one (F -> F (Fundamentals)), what a jump into the Guide searches
// `main`: the number the page is opened for, on a phone it stands right after the first column (app/phone-order.ts)
// `span`: the cells a column takes in each row (the movers' change is its $ and its (%) in two cells)
export interface HeadColumn { key: string; label: string; span?: number; hint?: string; full?: string; main?: boolean; wrap?: boolean; choices?: readonly string[]; match?: ChoiceMatch; noFilter?: boolean; center?: boolean; /** numbers and money: the name at the right like the values */ right?: boolean; levels?: boolean; computed?: boolean; examples?: readonly string[]; /** the shown word and tooltip of an entry of `choices` */ choiceName?: (choice: string) => string; choiceHint?: (choice: string) => string | undefined }

/** what a table hands its head: the state and what a click or typing does to it (useTypedTable, or Positions from prefs) */
export interface TableControl {
  sort: Sort | null;
  filters: Record<string, string>;
  types: Record<string, ColumnType>;
  detected: Record<string, ColumnType>;
  onSort: (key: string) => void;
  onFilter: (key: string, value: string) => void;
  onType: (key: string, reset: boolean) => void;
  /** the enum-like columns' values from all the rows (shared/choice-filter.ts enumColumns): a text column without its
   * own `choices` gets the quick list from here */
  enums?: Record<string, readonly string[]>;
  /** the named classes of the numeric columns that have them (shared/named-ranges.ts rangeColumns): Market cap's sizes */
  ranges?: Record<string, RangeList>;
}

export const FILTER_DEBOUNCE_MS = 250;

const TYPE_CLASSES: Record<ColumnType, string> = { ...COL_TYPE_CLASSES, frequency: 'bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300' };
// the engine's words (type names and filter help) are its own constants: their Russian lines are keyed by the same
// text and typed-head.test.ts checks that none is missing
const word = (text: string): string => t(text);

function TypeBadge({ type, detected, onClick, className = 'flex-none' }: { type: ColumnType; detected: ColumnType; onClick: (reset: boolean) => void; className?: string }) {
  const set = type !== detected;
  const how = set ? t('set by you, detected: {type}', { type: word(TYPE_NAMES[detected]) }) : t('auto-detected');
  return (
    <button type="button" className={`${className} hit rounded border px-1 text-[10px] font-bold leading-4 tracking-wide transition-opacity hover:opacity-100 ${set ? 'border-slate-400 opacity-100' : 'border-transparent opacity-75'} ${TYPE_CLASSES[type]}`}
      title={t('Column type: {type} ({how}). Click for the next type, Shift+click for the detected one', { type: word(TYPE_NAMES[type]), how })}
      onClick={(e) => { e.stopPropagation(); onClick(e.shiftKey); }} data-type-badge={type}>{TYPE_LABELS[type]}</button>
  );
}

// tap-text: 16 px on a touch screen, so iOS does not zoom the page into the filter (index.css)
const INPUT = 'tap-text w-full min-w-0 rounded-md border py-1 pl-2 text-xs font-normal placeholder:text-slate-400 focus:outline-none dark:placeholder:text-slate-500';
// the focus border in --brand-strong: 3:1 or more on the field in both themes (the ring colour was 2.5:1 on white)
const IDLE = 'border-slate-300 bg-white text-slate-900 focus:border-brand-strong dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';
const ACTIVE = 'border-brand-ring bg-brand-soft text-brand-ink focus:border-brand-strong';
const INVALID = 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-950 dark:text-rose-200';

/**
 * One filter input: typing applies after a short pause, Enter at once, ✕ or Esc clears at once; a filter that cannot be
 * read turns red and says why in its tooltip. `note` is a small grey text inside on the right (the number of rows).
 * A `title` never shows on a touch screen, and a red filter said nothing there (review UX4, 2026-12-08): while the input
 * has the focus a tip under or over it (ui/Tip.tsx) says why a red filter cannot apply, anywhere, and on a touch screen
 * an empty field also gets the column's `hint` and the filter examples (app/filter-tip.ts); the input points at it with
 * aria-describedby
 */
function FilterInput({ name, label, value, type, onChange, placeholder, note, noteTitle, badge, hint, examples: own }: { examples?: readonly string[]; name: string; label: string; value: string; type: ColumnType; onChange: (value: string) => void; placeholder?: string; note?: string; noteTitle?: string; badge?: React.ReactNode; hint?: string }) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const apply = useRef(onChange);
  apply.current = onChange;
  useEffect(() => { setText(value); }, [value]);
  const flush = (next: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    if (next !== value) apply.current(next);
  };
  // a window closed or a tab left while the pause runs still keeps what was typed
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); if (pending.current !== null) apply.current(pending.current); }, []);
  const type_ = (next: string) => {
    setText(next);
    if (timer.current !== null) clearTimeout(timer.current);
    pending.current = next;
    timer.current = setTimeout(() => { timer.current = null; pending.current = null; apply.current(next); }, FILTER_DEBOUNCE_MS);
  };
  const clear = () => { setText(''); flush(''); };
  const active = text.trim() !== '';
  const compiled = active ? compile(text, type) : null;
  const error = compiled && !compiled.ok ? compiled.error : '';
  // one example a line (shared/typed-columns.ts TYPE_HELP), a filter that cannot apply says why on the first line
  const why = error ? `${t('Cannot apply this filter: {error}', { error })}.` : '';
  const examples = own ? own.slice() : TYPE_HELP[type].map(word);
  const help = (why ? [why] : []).concat(examples).join('\n');
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tipId = useId();
  const shows = filterTip({ focused, touch: focused && noHover(), text, error });
  const tip = shows.why || shows.help;
  return (
    <div className="relative flex items-center">
      {/* the column's type badge sits inside the input, at its left (owner 2026-11-28: the head holds the name alone, so a
          column is no wider than its name and its values need); the text starts after it */}
      {badge && <span className="absolute inset-y-0 left-1 z-[1] flex items-center">{badge}</span>}
      <input type="text" className={`${INPUT} ${error ? INVALID : active ? ACTIVE : IDLE}`} style={{ paddingRight: `${(note ? note.length * 0.45 + 0.4 : 0) + (active ? 1.4 : 0.4)}rem`, paddingLeft: badge ? `${TYPE_LABELS[type].length * 0.42 + 1}rem` : undefined }}
        value={text} placeholder={placeholder ?? TYPE_PLACEHOLDERS[type]} spellCheck={false} autoComplete="off" aria-label={t('Filter {name}', { name: label })} aria-invalid={error ? true : undefined} title={help}
        ref={input} aria-describedby={tip ? tipId : undefined} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onChange={(e) => type_(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); flush(text); }
          else if (e.key === 'Escape' && text !== '') { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); clear(); }
        }} data-filter={name} />
      <span className="absolute inset-y-0 right-1.5 flex items-center gap-1">
        {note && <span className="pointer-events-none text-[0.7rem] font-normal text-muted" title={noteTitle} data-filter-note>{note}</span>}
        {active && <button type="button" className="hit grid size-4 place-items-center rounded-full text-[0.65rem] leading-none text-muted hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white" title={t('Clear this filter')} aria-label={t('Clear the {name} filter', { name: label })} onClick={clear} data-filter-clear={name}>✕</button>}
      </span>
      {tip && (
        <Tip id={tipId} anchor={input.current} width={288} data-filter-tip={name}>
          {why && <span className="font-semibold text-rose-700 dark:text-rose-300" data-filter-error>{why}</span>}
          {shows.help && hint && <span data-filter-hint>{hint}</span>}
          {shows.help && examples.map((line, i) => <span key={i}>{line}</span>)}
        </Tip>
      )}
    </div>
  );
}

const HEAD_JUSTIFY = { left: '', center: 'justify-center', right: 'justify-end' } as const;
const HEAD_TEXT = { left: 'text-left', center: 'text-center', right: 'text-right' } as const;
/** the quick list before a column's name: its named ranges when it holds numbers, else its own choices or the ones found in the rows */
export function quickList(control: Pick<TableControl, 'types' | 'enums' | 'ranges'>, c: { key: string; choices?: readonly string[] }) {
  const type = control.types[c.key] ?? 'string';
  const named = isNumeric(type) ? control.ranges?.[c.key] : undefined;
  if (named) return { named };
  const choices = c.choices ?? (type === 'string' || type === 'frequency' ? control.enums?.[c.key] : undefined);
  return choices && choices.length > 0 ? { choices } : null;
}

const arrow = (sort: Sort | null, key: string): string => (sort && sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : '');

/**
 * The two header rows of a table. `th` and `filterTh` are the cell classes of the table it sits in, `extras` what a
 * column puts before its name, at the left edge (Positions: the columns icon before "Symbol"), `inputs` what a column's filter input gets.
 * A column's `hint` shows in the themed tooltip over its name (ui/ColumnHelp.tsx, no `title` beside it, so two tooltips
 * never show together); `guide`: the page of the Guide's column reference the table is listed under, its columns with a
 * hint get the ⓘ that opens the Guide at their entry
 */
export function TypedHead({ cols, control, className, th = '', filterTh = '', extras = {}, inputs = {}, guide }: {
  cols: HeadColumn[];
  control: TableControl;
  className?: string;
  th?: string;
  filterTh?: string;
  extras?: Record<string, React.ReactNode>;
  inputs?: Record<string, { placeholder?: string; note?: string; noteTitle?: string }>;
  guide?: GuidePage;
}) {
  return (
    <thead className={className} data-typed-head>
      <tr>
        {cols.map((c) => {
          const dir = control.sort && control.sort.key === c.key ? control.sort.dir : 0;
          return (
            <th key={c.key} colSpan={c.span} className={th} aria-sort={dir === 1 ? 'ascending' : dir === -1 ? 'descending' : undefined} data-col={c.key}>
              {/* every name is aligned as its values (owner 2026-12-22: numbers and money right, text left, app/head-align.ts;
                  until then every name started at the left edge) and may take two lines; the type badge lives in the filter input under it (owner
                  2026-11-28, it stood at the right of the name since 2026-11-25) */}
              <div className={`flex items-end gap-1 ${c.wrap ? 'flex-wrap' : ''} ${HEAD_JUSTIFY[headAlign(c)]}`} data-head-align={headAlign(c)}>
                {extras[c.key]}
                {/* the quick list of an enum-like column BEFORE its name (owner 2026-12-06: "add icon before column header
                    text for repeatable words which may be enums, like Freq, Qualified, Sector, Type"): the column's own
                    choices, or found in the rows when its type is text or payment frequency */}
                {(() => {
                  const list = quickList(control, c);
                  if (!list) return null;
                  const { named } = list;
                  if (named) return <ChoiceFilter label={c.label} choices={named.choices} rules={rangeRules(named)} name={(x) => t(x)} hint={(x) => rangeHint(named.ranges, x)} value={control.filters[c.key] ?? ''} onChange={(v) => control.onFilter(c.key, v)} />;
                  return <ChoiceFilter label={c.label} choices={list.choices} match={c.match} name={c.choiceName} hint={c.choiceHint} value={control.filters[c.key] ?? ''} onChange={(v) => control.onFilter(c.key, v)} />;
                })()}
                {/* pb-0.5: the name's last line stands on the middle line of the 18 px type badge (and of the columns icon in
                    Positions), not 2 px under it: measured in the browser, the name box is 13.2 px and all are bottom-aligned */}
                <ColumnHelp hint={c.hint} ask={guide ? guideAsk(guide, c) : undefined} name={c.full ?? c.label} overlay tight={headAlign(c) === 'right'} className="flex min-w-0 items-end">
                  {(describedBy) => (
                    <button type="button" className={`min-w-0 cursor-pointer whitespace-normal pb-0.5 ${HEAD_TEXT[headAlign(c)]} font-[inherit] hover:text-brand-strong`}
                      title={c.hint ? undefined : t('Sort by {name}', { name: c.label })} aria-describedby={describedBy} onClick={() => control.onSort(c.key)} data-sort={c.key}>{c.label}{arrow(control.sort, c.key)}</button>
                  )}
                </ColumnHelp>
              </div>
            </th>
          );
        })}
      </tr>
      <tr data-filter-row>
        {cols.map((c) => (
          <th key={c.key} colSpan={c.span} className={filterTh} data-col={c.key}>
            {!c.noFilter && <FilterInput name={c.key} label={c.label} hint={c.hint} examples={c.examples} value={control.filters[c.key] ?? ''} type={control.types[c.key] ?? 'string'} onChange={(v) => control.onFilter(c.key, v)} {...inputs[c.key]}
              badge={<TypeBadge type={control.types[c.key] ?? 'string'} detected={control.detected[c.key] ?? 'string'} onClick={(reset) => control.onType(c.key, reset)} />} />}
            {!c.noFilter && c.levels && <LevelButtons name={c.key} only={c.computed} value={control.filters[c.key] ?? ''} onChange={(v) => control.onFilter(c.key, v)} />}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** the cell a table shows when its filters leave no row */
export const NoMatch = ({ span, text }: { span: number; text?: string }) => <td colSpan={span} className="px-2 py-3 !text-left text-sm font-normal text-muted" data-no-match>{text ?? t('No rows match the filters')}</td>;
