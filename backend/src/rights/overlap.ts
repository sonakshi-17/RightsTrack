export type RightWindow = {
  titleId: string;
  territory: string;
  startDate: string;
  endDate: string;
  exclusive: boolean;
};

export function findOverlap<T extends RightWindow & { id: string }>(
  proposed: RightWindow,
  candidates: readonly T[],
  updatingId?: string,
): T | undefined {
  return candidates.find(
    (existing) =>
      existing.id !== updatingId &&
      proposed.titleId === existing.titleId &&
      (proposed.exclusive || existing.exclusive) &&
      (proposed.territory === 'WORLD' ||
        existing.territory === 'WORLD' ||
        proposed.territory === existing.territory) &&
      proposed.startDate <= existing.endDate &&
      existing.startDate <= proposed.endDate,
  );
}
