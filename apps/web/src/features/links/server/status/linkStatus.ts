import "server-only";

import type { ContentStatus } from "@hvelv/db/enums";

export type LinkStatusRow = {
  isActive: boolean;
  isArchived: boolean;
  expiresAt: Date | null;
  dataRoomId: string | null;
  dataRoom: { isArchived: boolean } | null;
  document: {
    status: ContentStatus;
    deletedAt: Date | string | null;
    isArchived: boolean;
  } | null;
  domainId: string | null;
  domain: {
    archived: boolean | null | undefined;
    verified?: boolean | null | undefined;
    expiredUrl: string | null;
    notFoundUrl: string | null;
  } | null;
};

export type LinkStatus = {
  isValid: boolean;
  reason?: "expired" | "inactive" | "archived" | "unavailable" | undefined;
  redirectUrl?:
    | {
        expiredUrl?: string | null | undefined;
        notFoundUrl?: string | null | undefined;
      }
    | undefined;
};

/** Cached payloads can outlive `expiresAt` by a full revalidation window.
 * `unstable_cache` may also rehydrate a Date as an ISO string, so accept both. */
export type CachedLinkExpiryRow = {
  expiresAt: Date | string | null;
  domain: {
    expiredUrl: string | null;
    notFoundUrl: string | null;
  } | null;
};

/** The same expired verdict as `validateLinkStatus`, evaluated at read time.
 * Returns null while the link is still valid. */
export function expiredLinkStatus(
  link: CachedLinkExpiryRow,
): LinkStatus | null {
  const millis =
    link.expiresAt instanceof Date
      ? link.expiresAt.getTime()
      : link.expiresAt
        ? Date.parse(link.expiresAt)
        : Number.NaN;
  if (!Number.isFinite(millis) || millis > Date.now()) return null;

  const expiredUrl = link.domain?.expiredUrl || null;
  const notFoundUrl = link.domain?.notFoundUrl || null;
  return {
    isValid: false,
    reason: "expired",
    redirectUrl: expiredUrl
      ? { expiredUrl }
      : notFoundUrl
        ? { notFoundUrl }
        : undefined,
  };
}

export function validateLinkStatus(link: LinkStatusRow): LinkStatus {
  const expired = expiredLinkStatus(link);
  if (expired) return expired;

  const notFoundUrl = link.domain?.notFoundUrl || null;
  const isInactive = !link.isActive;
  const isArchived = link.isArchived;
  // Mirror guardViewerLink exactly (this module stays import-light by
  // inlining): a referenced room/domain row that cannot be proven live
  // fails closed. Payloads now always carry Domain.verified.
  const roomArchived =
    link.dataRoomId !== null && (!link.dataRoom || link.dataRoom.isArchived);
  const isDomainUnavailable =
    link.domainId !== null &&
    (!link.domain ||
      link.domain.archived === true ||
      link.domain.verified !== true);

  if (isInactive) {
    return {
      isValid: false,
      reason: "inactive",
      redirectUrl: notFoundUrl ? { notFoundUrl } : undefined,
    };
  }

  if (isArchived) {
    return {
      isValid: false,
      reason: "archived",
      redirectUrl: notFoundUrl ? { notFoundUrl } : undefined,
    };
  }

  // Drives the recipient to an unavailable screen before any gate effort
  // (view/agreement recording) when the shared document itself is gone.
  const doc = link.document;
  if (
    doc &&
    (doc.status !== "active" || doc.deletedAt != null || doc.isArchived)
  ) {
    return {
      isValid: false,
      reason: "unavailable",
      redirectUrl: notFoundUrl ? { notFoundUrl } : undefined,
    };
  }

  if (roomArchived || isDomainUnavailable) {
    return {
      isValid: false,
      reason: "unavailable",
      redirectUrl: notFoundUrl ? { notFoundUrl } : undefined,
    };
  }

  return { isValid: true };
}
