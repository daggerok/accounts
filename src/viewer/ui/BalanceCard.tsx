/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import type { Point } from '../../shared/history';
import type { PulseMark } from '../app/pulse';
import { BalanceChart, type Exact, type Flows, type PeriodPref } from './BalanceChart';
import { BalanceHead } from './BalanceHead';
import { Card } from './Card';

// The balance card of a Summary, one for Fidelity Summary and ADP Summary (owner 2026-11-30: "why we have so different
// balance headers? fix it"; the scope tree plan 2026-12-03: one Balance card for any scope): the head (BalanceHead: the
// balance with its change lines on the left, the facts on the right), the chart with its periods under it, and the
// chart big in the ⤢ window. Each page keeps its own period (`of`)
// `extra`: under the chart (the combined card's check line and how it is computed)
export function BalanceCard({ id, head, title, titleHint, pulse, value, lines, facts, series, of, flows, exact, empty, tall, extra }: {
  id: string; head: string; title: string; titleHint?: string; pulse: PulseMark;
  value: string; lines: ReactNode; facts: ReactNode;
  series: Point[]; of?: PeriodPref; flows: Flows; exact?: Exact; empty?: string; tall?: number; extra?: ReactNode;
}) {
  return (
    <Card id={id} pulse={pulse} title={title} titleHint={titleHint} expand={<BalanceChart series={series} of={of} flows={flows} exact={exact} big empty={empty} />}>
      <BalanceHead id={head} value={value} lines={lines} facts={facts} />
      <BalanceChart series={series} of={of} flows={flows} exact={exact} empty={empty} tall={tall} />
      {extra}
    </Card>
  );
}
