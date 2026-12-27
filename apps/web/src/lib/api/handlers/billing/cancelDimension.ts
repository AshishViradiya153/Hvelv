import type { CancelSwitchDimension } from "@/features/billing/server/subscriptions/stripe/plans/releaseScheduledPlan";
import { ApiError } from "@/lib/api/errors";

/** Absent dimension cancels all (documented); present-but-invalid never does. */
export function parseCancelDimension(body: unknown): CancelSwitchDimension {
  if (body === null || body === undefined) return "all";
  if (typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid schedule cancellation body",
    });
  }
  const dimension = (body as { dimension?: unknown }).dimension;
  if (dimension === undefined) return "all";
  if (dimension === "plan" || dimension === "interval" || dimension === "all") {
    return dimension;
  }
  throw new ApiError({
    code: "bad_request",
    message: "dimension must be 'plan', 'interval' or 'all'",
  });
}
