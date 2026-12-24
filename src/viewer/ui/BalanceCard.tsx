/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import type { Point } from '../../shared/history';
import type { DaysProgress, FlowSource } from '../app/candle-view';
import type { PulseMark } from '../app/pulse';
import { BalanceChart, type Exact, type Flows, type PeriodPref } from './BalanceChart';
import { BalanceHead } from './BalanceHead';
import { Card } from './Card';

// The balance card of a Summary, one for Fidelity Summary and ADP Summary (owner 2026-11-30: "why we have so different
// balance headers? fix it"; the scope tree plan 2026-12-03: one Balance card for any scope): the head (BalanceHead: the
// balance with its change lines on the left, the facts on the right), the chart with its periods under it, and the
// chart big in the ⤢ window. Each page keeps its own period (`of`)
// `extra`: under the chart (the combined card's check line); `how`: the ? of the head (ui/Card.tsx)
// `sources`, `source`, `progress`: the sources of the scope for the Line | Candles view and how far the daily 401k table
// is (ui/BalanceChart.tsx), the same in the card and in ⤢; the title names the scope, a new one resets the chart's zoom
export function BalanceCard({ id, head, title, titleHint, pulse, value, lines, facts, series, of, flows, exact, empty, tall, extra, how, sources, source, today, progress, read }: {
  id: string; head: string; title: string; titleHint: string; pulse: PulseMark;
  value: string; lines: ReactNode; facts: ReactNode;
  series: Point[]; of?: PeriodPref; flows: Flows; exact?: Exact; empty?: string; tall?: number; extra?: ReactNode; how?: ReactNode;
  sources?: readonly FlowSource[]; source?: string; today?: string; progress?: DaysProgress | null; read?: boolean;
}) {
  return (
    <Card id={id} pulse={pulse} title={title} titleHint={titleHint} how={how} expand={<BalanceChart series={series} of={of} flows={flows} exact={exact} big empty={empty} sources={sources} source={source} today={today} progress={progress} scope={title} read={read} />}>
      <BalanceHead id={head} value={value} lines={lines} facts={facts} />
      <BalanceChart series={series} of={of} flows={flows} exact={exact} empty={empty} tall={tall} sources={sources} source={source} today={today} progress={progress} scope={title} read={read} />
      {extra}
    </Card>
  );
}
