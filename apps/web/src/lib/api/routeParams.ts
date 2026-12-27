import { ApiError } from "@/lib/api/errors";

export type RouteParams = Record<string, string | string[]>;

/** Catch-all params arrive as string[]; take the first non-empty value, else 400. */
export function routeParam(params: RouteParams, key: string): string {
  const value = params[key];
  const first = Array.isArray(value)
    ? value.find((v) => v.trim())
    : value?.trim()
      ? value.trim()
      : undefined;
  if (!first) {
    throw new ApiError({
      code: "bad_request",
      message: `Missing route param: ${key}`,
    });
  }
  return first;
}
