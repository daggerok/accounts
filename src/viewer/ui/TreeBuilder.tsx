import type { FilterGroupNode } from '../../shared/filter-tree';
import { GroupCard } from './GroupCard';

// The builder of a screen's rules (plan composable-screener, step 2): the root group with its rules and sub-groups
export function TreeBuilder({ tree, onChange }: { tree: FilterGroupNode; onChange: (t: FilterGroupNode) => void }) {
  return <GroupCard tree={tree} node={tree} depth={1} onChange={onChange} />;
}
