import "server-only";

import { ApiError } from "@/lib/api/errors";

function assertFiniteDate(value: Date | undefined, label: string) {
  if (value && Number.isNaN(value.getTime())) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid ${label}`,
    });
  }
}

export function assertDateOrder(
  start: Date | undefined,
  end: Date | undefined,
  labels: { start: string; end: string } = { start: "start", end: "end" },
) {
  assertFiniteDate(start, labels.start);
  assertFiniteDate(end, labels.end);
  if (start && end && start >= end) {
    throw new ApiError({
      code: "bad_request",
      message: `${labels.start} must be before ${labels.end}`,
    });
  }
}
