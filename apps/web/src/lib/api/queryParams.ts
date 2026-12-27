import { booleanQuery } from "@hvelv/shared/api/pagination";

import { ApiError } from "@/lib/api/errors";
import { parseStringArray } from "@/lib/utils/parseStringArray";

// Query field contract lives in @hvelv/shared/api/pagination; re-exported
// for existing imports.
export { booleanQuery };

/** Boolean param accepting `1`/`true` and `0`/`false` (case-insensitive); absent/unrecognized → undefined
 * so callers keep their own default. */
export function readBooleanParam(
  params: URLSearchParams,
  key: string,
): boolean | undefined {
  const raw = params.get(key)?.trim().toLowerCase();
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return undefined;
}

export function readJsonList(
  params: URLSearchParams,
  key: string,
): string[] | undefined {
  const raw = params.get(key);
  if (!raw) return undefined;
  const parsed = parseStringArray(raw);
  if (!parsed.ok) {
    throw new ApiError({
      code: "bad_request",
      message: `${key} must be a JSON array`,
    });
  }
  return parsed.values.length > 0 ? parsed.values : undefined;
}
