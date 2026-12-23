/// <reference lib="esnext" />
import { ICON_BUTTON } from './icons';

// A tool of a card's head drawn as its icon alone (owner 2026-12-22: "I dont want to see word export, its just enough to
// have a tooltips on hover"): the words are its tooltip and its name for a screen reader. Export and Back use it; the
// Export and Import menus are the same button with a list (ui/MenuButton.tsx `icon`)
export const ToolButton = ({ icon, label, onClick, name }: { icon: React.ReactNode; label: string; onClick: () => void; /** the data attribute it is found by */ name: string }) => (
  <button type="button" className={ICON_BUTTON} onClick={onClick} title={label} aria-label={label} {...{ [`data-${name}`]: '' }}>{icon}</button>
);
