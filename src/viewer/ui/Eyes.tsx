/// <reference lib="esnext" />
/**
 * The 👀 of the Watch button drawn as two eyes (owner 2026-12-02: "your eyes are moving left/right with head. but i
 * wanted that they will watch to left/right"): an emoji moves only as a whole, so the eyes are an SVG. Three looks:
 * - `open`: at rest, looking to the left like the emoji ("use position of eyes like in regular eyes emoji")
 * - `moving`: while the reload's fresh read is on its way the lids blink and the pupils look right and left (index.css
 *   eyes-wait)
 * - `sleeping`: watching between reads, the eyes shut like asleep and a Zzz floats over them instead of the blue dot
 *   (owner 2026-12-02: "instead of blue dot use Z or Zzz like when someone is sleeping and eyes can be closed"); once a
 *   minute the right eye opens for a moment to check and shuts again ("in full eye will be opened only when its time
 *   for update", index.css eye-peek)
 */
export type EyesMode = 'open' | 'moving' | 'sleeping';
export function Eyes({ mode }: { mode: EyesMode }) {
  return (
    <svg viewBox="0 0 24 18" width="1.35em" height="1em" aria-hidden className={mode === 'moving' ? 'eyes-wait' : undefined} data-eyes={mode}>
      {mode === 'sleeping'
        ? (
          <g key="asleep">
            <g>
              {[7, 17].map((cx) => (
                // a shut eye: the lid's lower edge, curved down, in the button's text colour
                <path key={cx} className={cx === 17 ? 'eye-lid' : undefined} d={`M ${cx - 4.4} 9.6 Q ${cx} 13.4 ${cx + 4.4} 9.6`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
              ))}
            </g>
            <OpenEye cx={17} className="eye-peek" />
          </g>
        )
        : <g key="awake">{[7, 17].map((cx) => <OpenEye key={cx} cx={cx} className="eye" />)}</g>}
    </svg>
  );
}

function OpenEye({ cx, className }: { cx: number; className: string }) {
  return (
    <g className={className}>
      <ellipse cx={cx} cy={9} rx={4.6} ry={7.6} fill="#fff" stroke="#1e293b" strokeWidth={0.9} />
      <circle className="pupil" cx={cx - 1.8} cy={10.2} r={2.6} fill="#111827" />
    </g>
  );
}

/** the Zzz over sleeping eyes: three z, each a size bigger, pulsing slowly like the blue dot did (index.css zzz) */
export function Zzz() {
  return (
    <span className="zzz pointer-events-none absolute -right-2.5 -top-3 flex items-end font-bold leading-none text-[var(--brand-ring)]" aria-hidden data-zzz>
      <span className="text-[7px]">z</span><span className="text-[8px]">z</span><span className="text-[10px]">Z</span>
    </span>
  );
}
