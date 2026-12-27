export function pushCapped<T>(list: T[], item: T, cap: number): T[] {
  const limit = Number.isFinite(cap)
    ? Math.floor(cap)
    : Number.POSITIVE_INFINITY;
  if (limit <= 0) return [];
  return [...list, item].slice(-limit);
}
