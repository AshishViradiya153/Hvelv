import "server-only";

/** Positive version numbers from `versionNumbers`, or undefined when absent. */
export function parseOptionalVersionNumbers(
  searchParams: URLSearchParams,
): number[] | undefined {
  const raw =
    searchParams.get("versionNumbers") ?? searchParams.get("version_numbers");
  if (!raw) return undefined;

  const unique = [
    ...new Set(
      raw
        .split(",")
        // Strict digits only: 0, -1, 1.5, and 1e3 are not version numbers.
        .map((value) => (/^\d+$/.test(value.trim()) ? Number(value) : NaN))
        .filter((value) => Number.isSafeInteger(value) && value >= 1),
    ),
  ];
  return unique.length > 0 ? unique : undefined;
}

export function parseVersionNumbers(
  searchParams: URLSearchParams,
  fallbackVersion: number,
): number[] {
  return parseOptionalVersionNumbers(searchParams) ?? [fallbackVersion];
}
