/// <reference lib="esnext" />
import { useMemo } from 'react';
import { MAP_SCALE, TILE_LINE, TILE_PAD, tileFill, tileInk, tileLabel, tileLogo, type Tile } from '../app/growth-map';
import { treemap } from '../app/treemap';
import { pct, signedPct, signedUsd, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { DataTable, type DataColumn } from './DataTable';
import { GainLoss } from './GainLoss';
import { useBoxHeight } from './useBoxHeight';
import { useBoxWidth } from './useBoxWidth';
import { builtName } from './HoldingsDonut';
import { useStore } from './useStore';
import { useTypedTable } from './useTypedTable';
import { TickerText } from './TickerText';

// The map and the list of Holdings performance (rules/reusable-components.md): a tile a holding or group, its area the
// value, its colour the result against the +-15% scale (green profit, red loss, grey while it has none). The tile says
// its name and result as large as they fit, black or white by its shade; the tooltip always says value, result and share. The list is the same tiles as rows

// `noteOf`: a line under a tile's tooltip, also the tooltip of its Gain in the list: where a period counts from or why it has no number
export function HoldingsMap({ tiles, view, name, noteOf }: { tiles: readonly Tile[]; view: 'map' | 'list'; name: string; noteOf?: (x: Tile) => string }) {
  const tip = (x: Tile) => `${builtName(x.name)}${x.description ? ` (${x.description})` : ''}: ${usd(x.value)}, ${x.pct === null ? '--' : signedPct(x.pct)}${x.gain === null ? '' : ` (${signedUsd(x.gain)})`}, ${pct(x.share)}${noteOf?.(x) ? `\n${noteOf(x)}` : ''}`;
  if (view === 'list') return <TileList tiles={tiles} name={name} noteOf={noteOf} />;
  return <TileMap tiles={tiles} name={name} tip={tip} />;
}

const LIST_COLS = (noteOf?: (x: Tile) => string): DataColumn<Tile>[] => [
  { key: 'name', label: t('Name'), text: (x) => `${builtName(x.name)} ${x.description}`.trim(), className: 'max-w-[18rem]', cell: (x) => <><div className="truncate">{x.description ? <TickerText symbol={x.name} /> : builtName(x.name)}</div>{x.description && <div className="truncate text-xs text-muted">{x.description}</div>}</> },
  { key: 'value', label: t('Value'), text: (x) => usd(x.value), value: (x) => x.value, right: true },
  { key: 'gain', label: t('Gain'), text: (x) => signedUsd(x.gain), value: (x) => x.gain ?? undefined, right: true, cell: (x) => <span title={noteOf?.(x) || undefined}>{x.gain === null ? <span className="text-muted">--</span> : <GainLoss usd={x.gain} pct={x.pct} />}</span> },
  { key: 'share', label: t('Allocation'), text: (x) => pct(x.share), value: (x) => x.share, right: true, className: 'text-muted' },
];
/** the tiles as the app's table */
function TileList({ tiles, name, noteOf }: { tiles: readonly Tile[]; name: string; noteOf?: (x: Tile) => string }) {
  const language = useStore(lang);
  const cols = useMemo(() => LIST_COLS(noteOf), [language, noteOf]);
  const rows = useMemo(() => tiles.slice(), [tiles]);
  return <DataTable name="holdings-list" cols={cols} table={useTypedTable(cols, rows, null, name)} keyOf={(x) => x.key} />;
}

/** the map itself: its own component, so its box is measured each time the map view opens */
function TileMap({ tiles, name, tip }: { tiles: readonly Tile[]; name: string; tip: (x: Tile) => string }) {
  const rects = useMemo(() => treemap(tiles.map((x) => ({ key: x.key, weight: x.value })), 100, 60), [tiles]);
  const byKey = new Map(tiles.map((x) => [x.key, x]));
  const { box, width } = useBoxWidth();
  const height = useBoxHeight(box) || width * 0.6;
  return (
    <div className="flex flex-1 flex-col">
      <div ref={box} className="relative w-full flex-auto overflow-hidden rounded-md" style={{ aspectRatio: '100 / 60' }} data-holdings-map={name}>
        {rects.map((r) => {
          const x = byKey.get(r.key)!;
          const result = x.pct === null ? '--' : signedPct(x.pct);
          const label = tileLabel(builtName(x.name), result, (r.w / 100) * width, (r.h / 60) * height);
          return (
            // the text takes its colour from the tile's own shade in each theme (app/growth-map.ts tileInk)
            <div key={r.key} data-tile={r.key} title={tip(x)} className="absolute overflow-hidden border border-white/70 text-(--ink-light) dark:border-slate-900/70 dark:text-(--ink-dark)"
              style={{ left: `${r.x}%`, top: `${(r.y / 60) * 100}%`, width: `${r.w}%`, height: `${(r.h / 60) * 100}%`, background: tileFill(x.pct), padding: TILE_PAD, fontSize: label?.size, lineHeight: TILE_LINE, '--ink-light': tileInk(x.pct, 'light'), '--ink-dark': tileInk(x.pct, 'dark') } as React.CSSProperties}>
              {label && <>{tileLogo(label, !!x.description) ? <div className="ticker-fit font-semibold"><TickerText symbol={x.name} /></div> : <div className="truncate font-semibold">{builtName(x.name)}</div>}{label.result && <div className="num whitespace-nowrap">{result}</div>}</>}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-muted" data-map-scale>
        <span className="num loss">-{MAP_SCALE}%</span>
        <span className="h-2 flex-1 rounded-full" style={{ background: 'linear-gradient(to right, var(--loss), color-mix(in srgb, var(--muted) 30%, transparent), var(--gain))' }} />
        <span className="num gain">+{MAP_SCALE}%</span>
      </div>
    </div>
  );
}
