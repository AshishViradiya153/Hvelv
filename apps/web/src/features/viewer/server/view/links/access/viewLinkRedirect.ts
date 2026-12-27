import "server-only";

import { redirect } from "next/navigation";

import { validateRedirectUrl } from "@/lib/utils/customDomainUtils";

export function redirectIfLinkExpired(redirectUrl?: {
  expiredUrl?: string | null | undefined;
  notFoundUrl?: string | null | undefined;
}): void {
  const expired = validateRedirectUrl(redirectUrl?.expiredUrl);
  if (expired) {
    redirect(expired);
  }
  const notFound = validateRedirectUrl(redirectUrl?.notFoundUrl);
  if (notFound) {
    redirect(notFound);
  }
}
