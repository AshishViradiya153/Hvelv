/** No observations is not the same as zero seconds. */
export function pageObservationKey(
  pageLabel: string,
  versionNumber: number,
): string {
  return `${pageLabel}:${versionNumber}`;
}

export function isPageUnmeasured(
  unmeasured: ReadonlySet<string> | undefined,
  pageLabel: string,
  versionNumber: number | null,
): boolean {
  if (versionNumber === null) return false;
  return unmeasured?.has(pageObservationKey(pageLabel, versionNumber)) ?? false;
}
