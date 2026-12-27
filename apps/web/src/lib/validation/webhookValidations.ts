const MAX_IDS_PARAM_CHARS = 4096;
const MAX_IDS = 100;

export function parseIdListParam(
  searchParams: URLSearchParams,
): string[] | null {
  const raw = searchParams.get("ids");
  if (raw === null) return null;
  if (raw.length > MAX_IDS_PARAM_CHARS) return [];
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, MAX_IDS);
}
