// "Accounts" as a wordmark in bold italic, in the brand colour (owner 2026-11-29: the app is no longer Fidelity's
// alone, the ADP 401k joins it; it was "Fidelity Accounts" since 2026-11-23). Drawn as text, no image file
export function Logo() {
  return (
    <span className="flex select-none items-baseline gap-2 text-[1.65rem] font-extrabold italic leading-none tracking-tight" style={{ color: 'var(--brand)' }}>
      Accounts
    </span>
  );
}
