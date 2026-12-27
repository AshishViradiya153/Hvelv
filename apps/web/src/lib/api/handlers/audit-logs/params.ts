import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes";
import { ApiError } from "@/lib/api/errors";

/** Present-but-empty filter params are client errors, never silent widenings. */
export function optionalFilterParam(
  searchParams: URLSearchParams,
  name: string,
): string | undefined {
  const raw = searchParams.get(name);
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ApiError({
      code: "bad_request",
      message: `${name} must not be empty`,
    });
  }
  return trimmed;
}

export function requireKnownAction(
  value: string,
  isKnown: (candidate: string) => boolean,
): AuditAction {
  if (!isKnown(value)) {
    throw new ApiError({
      code: "bad_request",
      message: `Unknown action: ${value}`,
    });
  }
  return value as AuditAction;
}

export function parseAuditActorType(
  searchParams: URLSearchParams,
): "VIEWER" | "all" {
  const actorTypeParam = searchParams.get("actorType");
  if (actorTypeParam === "VIEWER") return "VIEWER";
  if (actorTypeParam === "all" || actorTypeParam === null) return "all";
  throw new ApiError({
    code: "bad_request",
    message: 'actorType must be "VIEWER" or "all"',
  });
}

export function parseSinceDateParam(
  searchParams: URLSearchParams,
): Date | undefined {
  const sinceRaw = searchParams.get("sinceDate");
  const sinceTrimmed = sinceRaw?.trim();
  if (sinceRaw !== null && !sinceTrimmed) {
    throw new ApiError({
      code: "bad_request",
      message: "sinceDate must not be empty",
    });
  }
  const sinceDate = sinceTrimmed ? new Date(sinceTrimmed) : undefined;
  if (sinceDate && Number.isNaN(sinceDate.getTime())) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid sinceDate",
    });
  }
  return sinceDate;
}
