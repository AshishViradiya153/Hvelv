/** Older clients send null/undefined sheet names; those must never reach the DB. */
export function sanitizeSheetNames(
  names: Array<string | null | undefined> | undefined | null,
): string[] {
  return (names ?? []).filter(
    (name): name is string =>
      typeof name === "string" && name.trim().length > 0,
  );
}

/** Count-matched so the viewer shows its real tab count when names are unreadable. */
export function defaultSheetNames(count: number): string[] {
  const total = Math.max(1, Number.isFinite(count) ? count : 1);
  return Array.from({ length: total }, (_, index) => `Sheet ${index + 1}`);
}
