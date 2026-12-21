/// <reference lib="esnext" />
import { useMemo } from 'react';
import { MAP_SCALE, tileFill, type Tile } from '../app/growth-map';
import { treemap } from '../app/treemap';
import { pct, signedPct, signedUsd, usd } from '../app/format';
import { t } from '../app/i18n';
import { GainLoss } from './GainLoss';

// The map and the list of Holdings performance (rules/reusable-components.md): a tile a holding or group, its area the
// value, its colour the result against the +-15% scale (green profit, red loss, grey while it has none). The tile names
// itself while it is big enough; the tooltip always says value, result and share. The list is the same tiles as rows
const shown = (name: string): string => (name === 'Other' ? t('Other') : name);

export function HoldingsMap({ tiles, view, name }: { tiles: readonly Tile[]; view: 'map' | 'list'; name: string }) {
  const rects = useMemo(() => treemap(tiles.map((x) => ({ key: x.key, weight: x.value })), 100, 60), [tiles]);
  const byKey = new Map(tiles.map((x) => [x.key, x]));
  const tip = (x: Tile) => `${shown(x.name)}${x.description ? ` (${x.description})` : ''}: ${usd(x.value)}, ${x.pct === null ? '--' : signedPct(x.pct)}${x.gain === null ? '' : ` (${signedUsd(x.gain)})`}, ${pct(x.share)}`;
  if (view === 'list') {
    return (
      <table className="w-full text-sm [&_td]:py-1.5 [&_th]:py-1.5" data-holdings-list={name}>
        <thead><tr className="border-b border-slate-200 text-left text-xs text-muted dark:border-slate-700"><th className="font-medium">{t('Name')}</th><th className="text-right font-medium">{t('Value')}</th><th className="text-right font-medium">{t('Gain')}</th><th className="text-right font-medium">{t('Allocation')}</th></tr></thead>
        <tbody>
          {tiles.map((x) => (
            <tr key={x.key} data-row-key={x.key} className="border-b border-slate-100 dark:border-slate-800" title={tip(x)}>
              <td className="truncate">{shown(x.name)}{x.description && <div className="truncate text-xs text-muted">{x.description}</div>}</td>
              <td className="num text-right">{usd(x.value)}</td>
              <td className="text-right">{x.gain === null ? <span className="num text-muted">--</span> : <GainLoss usd={x.gain} pct={x.pct} />}</td>
              <td className="num text-right text-muted">{pct(x.share)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="relative w-full flex-auto overflow-hidden rounded-md" style={{ aspectRatio: '100 / 60' }} data-holdings-map={name}>
        {rects.map((r) => {
          const x = byKey.get(r.key)!;
          const big = r.w > 9 && r.h > 9;
          return (
            <div key={r.key} data-tile={r.key} title={tip(x)} className="absolute overflow-hidden border border-white/70 p-1 text-xs leading-tight dark:border-slate-900/70"
              style={{ left: `${r.x}%`, top: `${(r.y / 60) * 100}%`, width: `${r.w}%`, height: `${(r.h / 60) * 100}%`, background: tileFill(x.pct) }}>
              {big && <><div className="truncate font-semibold">{shown(x.name)}</div><div className={`num ${x.pct === null ? 'text-muted' : x.pct >= 0 ? 'gain' : 'loss'}`}>{x.pct === null ? '--' : signedPct(x.pct)}</div></>}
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
