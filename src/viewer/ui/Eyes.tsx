/// <reference lib="esnext" />
/**
 * The 👀 of the Watch button drawn as two eyes (owner 2026-12-02: "your eyes are moving left/right with head. but i
 * wanted that they will watch to left/right"): an emoji moves only as a whole, so the eyes are an SVG whose lids blink
 * and whose pupils look left, right and forward while the reload's fresh read is on its way (`moving`, index.css
 * eyes-wait); at rest they look to the left like the emoji (owner 2026-12-02: "when there are no watching do not look
 * forward! use position of eyes like in regular eyes emoji")
 */
export function Eyes({ moving }: { moving: boolean }) {
  return (
    <svg viewBox="0 0 24 18" width="1.35em" height="1em" aria-hidden className={moving ? 'eyes-wait' : undefined} data-eyes>
      {[7, 17].map((cx) => (
        <g key={cx} className="eye">
          <ellipse cx={cx} cy={9} rx={4.6} ry={7.6} fill="#fff" stroke="#1e293b" strokeWidth={0.9} />
          <circle className="pupil" cx={cx - 1.8} cy={10.2} r={2.6} fill="#111827" />
        </g>
      ))}
    </svg>
  );
}
