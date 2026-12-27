/// <reference lib="esnext" />
import { nextChecked, switchState, type SwitchState } from '../app/switch';

// The on/off switch of the app (workspace patterns/switch-toggle, the look of gex ChipSwitch at size sm: a 24 x 14 pill
// track, an 8 px knob, drawn in currentColor). Owner 2026-12-05: a checkbox for an on/off state is not good UX, the gex
// chip switches are the wanted look. Two forms:
//  - nested (no children): the track alone is the button, named by `label`, for a switch inside a chip that has an
//    action of its own; its click and keys never reach the chip
//  - standalone (with children): the whole pill is the button, the track is decoration on the left of the text
// `mixed` = a select-all where only some are chosen: knob in the middle, aria-checked stays false, a click turns it on
// (app/switch.ts nextChecked). `disabled` = the attribute, 50% opacity, not-allowed. The focus ring shows only while the
// keys walk the page (keys-focus), never after a pointer click; on a touch screen `hit` gives it a 24 px tall target.
// Toggle.tsx is the other control: two named choices (% or $) on one track

const TRACK = 'relative inline-flex h-3.5 w-6 flex-none items-center rounded-full border border-current transition-colors duration-150 motion-reduce:transition-none';
const TRACK_BG: Record<SwitchState, string> = { on: 'bg-current/30', mixed: 'bg-current/15', off: 'bg-transparent' };
const KNOB_LEFT: Record<SwitchState, string> = { on: 'left-[calc(100%-0.6875rem)]', mixed: 'left-[calc(50%-0.25rem)]', off: 'left-[0.1875rem]' };
const BUTTON = 'hit cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 keys-focus:outline-2 keys-focus:outline-offset-2 keys-focus:outline-solid keys-focus:outline-brand-ring';

function Track({ state, className = '' }: { state: SwitchState; className?: string }) {
  return (
    <span aria-hidden data-switch-track className={`${TRACK} ${TRACK_BG[state]} ${className}`}>
      <span data-switch-knob className={`absolute top-1/2 size-2 -translate-y-1/2 rounded-full bg-current transition-[left] duration-150 motion-reduce:transition-none ${KNOB_LEFT[state]}`} />
    </span>
  );
}

export function Switch({ checked, onChange, label, children, mixed = false, disabled = false, className = '', trackClassName = '', title }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** the nested form: its accessible name */
  label?: string;
  /** the standalone form: the visible text, the whole pill switches */
  children?: React.ReactNode;
  mixed?: boolean;
  disabled?: boolean;
  /** the standalone form: classes of the pill (text size and colour) */
  className?: string;
  /** classes of the track, e.g. the brand colour while it is on */
  trackClassName?: string;
  /** the standalone form: its tooltip */
  title?: string;
}) {
  const state = switchState(checked, mixed);
  const toggle = () => onChange(nextChecked(checked, mixed));
  if (children === undefined) {
    const stop = (e: React.SyntheticEvent) => e.stopPropagation();
    return (
      <button type="button" role="switch" aria-checked={state === 'on'} aria-label={label} data-mixed={mixed ? '' : undefined} disabled={disabled}
        onClick={(e) => { e.stopPropagation(); toggle(); }} onMouseDown={stop} onKeyDown={stop}
        className={`${BUTTON} flex-none rounded-full [--hit-x:4px] [--hit-y:5px]`}>
        <Track state={state} className={trackClassName} />
      </button>
    );
  }
  return (
    <button type="button" role="switch" aria-checked={state === 'on'} data-mixed={mixed ? '' : undefined} disabled={disabled} onClick={toggle} title={title}
      className={`${BUTTON} inline-flex items-center gap-1.5 rounded-md text-left [--hit-y:4px] ${className}`}>
      <Track state={state} className={trackClassName} />
      {children}
    </button>
  );
}
