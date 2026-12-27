import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { TrMsg } from "@hvelv/shared/lib/i18n/msgTr";

import { REQUEST_STATUSES, type RequestStatus } from "./requestStatus";

const REQUEST_STATUS_LABELS = {
  REQUESTED: msg`Requested`,
  SUBMITTED: msg`Submitted`,
  UNDER_REVIEW: msg`Under review`,
  APPROVED: msg`Approved`,
  WAIVED: msg`Waived`,
  CANCELLED: msg`Cancelled`,
} as const satisfies Record<RequestStatus, MessageDescriptor>;

function knownStatus(status: RequestStatus | null | undefined): RequestStatus {
  if (
    typeof status === "string" &&
    (REQUEST_STATUSES as readonly string[]).includes(status)
  ) {
    return status;
  }
  return "REQUESTED";
}

export function requestStatusVariant(
  status: RequestStatus | null | undefined,
): "default" | "secondary" | "destructive" | "outline" {
  const s = knownStatus(status);
  if (s === "APPROVED" || s === "WAIVED") return "default";
  if (s === "CANCELLED") return "secondary";
  if (s === "UNDER_REVIEW" || s === "SUBMITTED") return "outline";
  return "secondary";
}

/** Short firm-matching label. Never empty: unknown/null → Requested. */
export function requestStatusLabel(
  status: RequestStatus | null | undefined,
  translate: TrMsg,
): string {
  return translate(REQUEST_STATUS_LABELS[knownStatus(status)]);
}
