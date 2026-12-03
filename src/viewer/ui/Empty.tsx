/// <reference lib="esnext" />

// What a card says when it has nothing to show yet (rules/reusable-components.md): one quiet line under the card's head,
// which keeps its controls (owner 2026-11-30: "so our plates will jump less")
export const Empty = ({ text, name }: { text: string; name?: string }) => <p className="text-sm text-slate-500 dark:text-slate-400" data-empty={name}>{text}</p>;
