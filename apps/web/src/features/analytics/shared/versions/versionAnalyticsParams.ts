const EXCLUDE_INTERNAL = "excludeInternal";

function isExcludeInternal(value: string | null | undefined): boolean {
  return value === "true" || value === "1";
}

/** Two spellings exist for links; read them in the same order everywhere or endpoints disagree. */
export function readExcludeInternal(searchParams: URLSearchParams): boolean {
  return isExcludeInternal(
    searchParams.get("excludeInternal") ?? searchParams.get("exclude_internal"),
  );
}

export function setTimezoneParam(
  params: URLSearchParams,
  timeZone: string,
): void {
  params.set("timezone", timeZone);
}

export type AnalyticsScope = {
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  timeZone?: string | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
};

export function setScopeParams(
  params: URLSearchParams,
  scope: AnalyticsScope,
): void {
  if (scope.timeZone) {
    setTimezoneParam(params, scope.timeZone);
  }
  if (scope.since != null) {
    params.set("since", scope.since.toString());
  }
  if (scope.until != null) {
    params.set("until", scope.until.toString());
  }
  if (scope.excludeInternal) {
    params.set(EXCLUDE_INTERNAL, "true");
  }
  if (scope.dataroomId) {
    params.set("dataroomId", scope.dataroomId);
  }
  if (scope.groupId) {
    params.set("groupId", scope.groupId);
  }
}

/** Selected versions in canonical order (deduplicated ascending) so every
 * surface builds the same query key and path for the same selection. */
export function resolveVersions(
  versionNumbers: readonly number[] | null | undefined,
  versionNumber: number | null | undefined,
): number[] | null {
  const selected =
    versionNumbers && versionNumbers.length > 0
      ? versionNumbers
      : versionNumber != null
        ? [versionNumber]
        : null;
  if (!selected) return null;
  return [...new Set(selected)].sort((a, b) => a - b);
}
