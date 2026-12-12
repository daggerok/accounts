/// <reference lib="esnext" />

// ↻ and the words of what it reads again now: Load from the sheet in Get started, the compounder data in the columns window
// (owner 2026-12-12). One look for every "read this again" button of the app; `name` marks it for the checks (data-reload)
export const ReloadButton = ({ label, onClick, disabled, title, name }: { label: string; onClick: () => void; disabled?: boolean; title?: string; name?: string }) => (
  <button type="button" className="btn sm" disabled={disabled} title={title} onClick={onClick} data-reload={name}>↻ {label}</button>
);
