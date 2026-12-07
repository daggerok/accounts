/// <reference lib="esnext" />
// The rules of the on/off switch (ui/Switch.tsx, workspace patterns/switch-toggle), apart from the component so they
// have a unit test (rules/reusable-components.md). "mixed" is a select-all where only some are chosen: the knob sits in
// the middle, and a click or Space turns it on (chooses all)

export type SwitchState = 'on' | 'mixed' | 'off';

/** what the switch shows: mixed wins over checked */
export const switchState = (checked: boolean, mixed = false): SwitchState => (mixed ? 'mixed' : checked ? 'on' : 'off');

/** the value a click (or Space, or Enter) asks for: mixed -> on, otherwise the opposite of checked */
export const nextChecked = (checked: boolean, mixed = false): boolean => (mixed ? true : !checked);
