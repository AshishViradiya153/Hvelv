/** One `reset-password:` row from the Verification table. */
export type ResetTokenRow = {
  identifier: string;
  createdAt: Date | null;
};

/** Total order over reset tokens: issuance time first, identifier as the
 * tie-break so rows minted in the same millisecond still have one winner. */
export function compareResetTokens(a: ResetTokenRow, b: ResetTokenRow): number {
  const aTime = a.createdAt?.getTime() ?? Number.NEGATIVE_INFINITY;
  const bTime = b.createdAt?.getTime() ?? Number.NEGATIVE_INFINITY;
  if (aTime !== bTime) return aTime - bTime;
  if (a.identifier === b.identifier) return 0;
  return a.identifier < b.identifier ? -1 : 1;
}

/** Identifiers a rotation for `keep` may delete: only siblings that sort
 * strictly before it. The kept token and anything newer are never targets,
 * so overlapping reset requests cannot invalidate each other's newest link. */
export function staleResetTokenIdentifiers(
  rows: readonly ResetTokenRow[],
  keep: string,
): string[] {
  const keepRow = rows.find((row) => row.identifier === keep);
  if (!keepRow) return [];
  return rows
    .filter(
      (row) => row.identifier !== keep && compareResetTokens(row, keepRow) < 0,
    )
    .map((row) => row.identifier);
}
