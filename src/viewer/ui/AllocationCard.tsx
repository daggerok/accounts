import type { ReactNode } from 'react';
import type { Slice } from '../app/derive';
import { pickTab } from '../app/alloc-tab';
import { t } from '../app/i18n';
import type { PulseMark } from '../app/pulse';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { Allocation, AllocationBig, ViewSwitch } from './Allocation';
import { Card } from './Card';
import { Pills } from './Pills';
import { usePrefs } from './useStore';

export interface AllocationTab { key: string; name: string; slices: Slice[]; below?: ReactNode; how?: ReactNode }

// One Allocation card with a tab per cut (Sector, Security type, and Tax treatment where it exists) and one donut or
// bars switch for all of them (owner 2026-12-21: "merge our allocations in 1 allocation plate"). `below` is what a tab
// shows under its chart (the Combined Summary's check line), `how` how it is counted (the ? of the head, ui/Card.tsx)
export function AllocationCard({ id, tabs, pulse }: { id: string; tabs: AllocationTab[]; pulse?: PulseMark }) {
  const pr = usePrefs('allocTab');
  const keys = tabs.map((x) => x.key);
  const key = pickTab(keys, pr.allocTab[id]);
  const tab = tabs.find((x) => x.key === key)!;
  const nameOf = (k: string) => tabs.find((x) => x.key === k)!.name;
  return (
    <Card id={id} titleHint={t('How the value splits by the cut of the chosen tab, such as sector or security type: each slice with its share and dollars. The icon switches between a donut and bars, the expand icon opens the table')} pulse={pulse} title={t('Allocation')}
      lead={<Pills items={keys} value={key} label={t('Allocation by')} labelOf={nameOf} onChange={(k) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [id]: k } }))} />}
      tools={<ViewSwitch id={id} />} how={tab.how} expand={<AllocationBig id={id} slices={tab.slices} />}>
      <Allocation id={id} slices={tab.slices} />
      {tab.below}
    </Card>
  );
}
