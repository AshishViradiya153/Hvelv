/** Prompt only after the user deselects the last version. */
export function shouldShowVersionEmptyState(
  hasUserInteracted: boolean,
  effectiveVersionNumbers: readonly number[] | null,
): boolean {
  return hasUserInteracted && effectiveVersionNumbers === null;
}

export function resolveActiveVersionNumbers(
  versionNumbers: number[],
  selectedVersionNumbers: ReadonlySet<number>,
  hasUserInteracted: boolean,
  defaultVersionNumber: number | null,
): Set<number> {
  const active = new Set<number>();
  for (const versionNumber of versionNumbers) {
    if (
      selectedVersionNumbers.has(versionNumber) ||
      (!hasUserInteracted && defaultVersionNumber === versionNumber)
    ) {
      active.add(versionNumber);
    }
  }
  return active;
}

export function resolveToggledVersion(
  prevValues: readonly string[],
  nextValues: readonly string[],
): number | undefined {
  const prev = new Set(prevValues);
  const changed =
    nextValues.find((value) => !prev.has(value)) ??
    [...prev].find((value) => !nextValues.includes(value));
  return changed === undefined ? undefined : Number(changed);
}

/** The on-screen version counts as active, so the first click must deselect it. */
export function toggleVersionSelection(
  selected: readonly number[],
  versionNumber: number,
  defaultVersionNumber: number | null,
  hasUserInteracted: boolean,
): number[] {
  const isActive =
    selected.includes(versionNumber) ||
    (!hasUserInteracted && defaultVersionNumber === versionNumber);
  if (isActive) {
    return selected.filter((v) => v !== versionNumber);
  }
  return [...selected, versionNumber];
}
