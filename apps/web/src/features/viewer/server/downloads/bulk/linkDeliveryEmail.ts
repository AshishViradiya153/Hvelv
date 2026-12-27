import "server-only";

import { normalizeEmail as validEmail } from "@hvelv/shared/lib/recipientEmails";

import { ApiError } from "@/lib/api/errors";

function normalizeEmail(raw: string | null | undefined): string | null {
  return typeof raw === "string" ? validEmail(raw) : null;
}

export function linkZipDeliveryEmail(
  viewerEmail: string | null | undefined,
  notifyEmail: string | null | undefined,
  opts?: { required?: boolean | undefined },
): string {
  // The address typed for this export wins; the session address is the
  // fallback. Delivery only - identity always uses the proven address.
  const fromRequest = normalizeEmail(notifyEmail);
  if (fromRequest) return fromRequest;

  const fromView = normalizeEmail(viewerEmail);
  if (fromView) return fromView;

  if (opts?.required === false) return "";

  throw new ApiError({
    code: "bad_request",
    message: "Add the email address for your export reminder, then try again.",
  });
}
