import { ReactionCounts, ReactionType } from '@/types';

export const REACTION_TYPES: ReactionType[] = ['like', 'love', 'laugh', 'care', 'wow'];

export const REACTIONS: Record<
  ReactionType,
  { label: string; color: string }
> = {
  like: { label: 'Like', color: '#2F80ED' },
  love: { label: 'Love', color: '#EB5757' },
  laugh: { label: 'Laugh', color: '#F2A541' },
  care: { label: 'Care', color: '#BB6BD9' },
  wow: { label: 'Wow', color: '#00A6A6' },
};

export function getReactionTotal(counts?: ReactionCounts) {
  return REACTION_TYPES.reduce((total, type) => total + (counts?.[type] ?? 0), 0);
}

export function applyReactionSelection(
  counts: ReactionCounts | undefined,
  current: ReactionType | undefined,
  selected: ReactionType,
) {
  const nextCounts: ReactionCounts = { ...(counts ?? {}) };

  if (current) {
    nextCounts[current] = Math.max(0, (nextCounts[current] ?? 0) - 1);
  }

  if (current === selected) {
    return { reactions: nextCounts, myReaction: undefined };
  }

  nextCounts[selected] = (nextCounts[selected] ?? 0) + 1;
  return { reactions: nextCounts, myReaction: selected };
}
