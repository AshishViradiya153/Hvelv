import "server-only";

import { db } from "@hvelv/db";
import { dayKey } from "@hvelv/shared/lib/format";

import { hashEmailAnchor } from "@/lib/emails/keys";
import type { UploadBatchOperation } from "@/lib/emails/uploadBatch";
import { getAppOrigin } from "@/lib/env/envAccessors";
import { roomUrlBySlug } from "@/lib/utils";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";
import { getOrgLinkDetailUrl } from "@/lib/utils/routes/orgLinkRoutes";

export function linkNotificationEnabled(
  enableNotification: boolean | null | undefined,
): boolean {
  return enableNotification !== false;
}

/** Calendar day for view coalescing; both channels share it. */
function viewDay(input?: Date | string | null): string {
  return dayKey(input);
}

/** Stable viewer identity; casing never forks a thread. Email/name
 * segments are hashed: dedupe keys reach DB columns and Resend logs. */
function viewerKey(input: {
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
}): string {
  if (input.viewerId) return input.viewerId;
  const email = input.viewerEmail?.trim();
  if (email) return hashEmailAnchor(email.toLowerCase());
  const name = input.viewerName?.trim();
  if (name) return hashEmailAnchor(name.toLowerCase());
  return "anon";
}

/** Shared in-app/email dedupe key for one viewer on one link per day. */
export function viewDedupeKey(input: {
  linkId: string;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewedAt?: Date | string | null | undefined;
  isDownloadOnly?: boolean | null | undefined;
  kind?: string | null | undefined;
  downloaded?: boolean | null | undefined;
}): string {
  // One coalesced row per viewer per link per day across view kinds;
  // actual downloads keep their own namespace.
  const action =
    input.kind === "DOWNLOAD" || input.downloaded ? "download" : "view";
  return `${action}:${input.linkId}:${viewerKey(input)}:${viewDay(input.viewedAt)}`;
}

/** Resend idempotency key: one per viewer per link per day; Resend dedupes the key for 24h. */
export function docViewMessageKey(input: {
  linkId: string;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewedAt?: Date | string | null | undefined;
}): string {
  return `docview:${input.linkId}:${viewerKey(input)}:${viewDay(input.viewedAt)}`;
}

export function resolveNotifyEnabled(opts: {
  linkEnableNotification: boolean | null | undefined;
}): boolean {
  return linkNotificationEnabled(opts.linkEnableNotification);
}

export async function loadNotifyLink(linkId: string, organizationId?: string) {
  const link = await db.query.Link.findFirst({
    columns: {
      enableNotification: true,
      linkType: true,
      name: true,
      dataRoomId: true,
    },
    where: {
      id: linkId,
      ...(organizationId ? { organizationId } : {}),
    },
    with: {
      Organization: {
        columns: {
          name: true,
          slug: true,
        },
      },
      dataRoom: {
        columns: {
          name: true,
        },
      },
    },
  });

  if (!link) return null;

  return {
    enableNotification: link.enableNotification,
    linkType: link.linkType,
    name: link.name,
    dataRoomId: link.dataRoomId,
    dataRoom: link.dataRoom,
    organization: link.Organization,
  };
}

/** Absolute notification URL to an in-app path, preserving query/hash. */
export function toAppPath(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return url;
  }
}

function notifyBaseUrl(): string {
  return getAppOrigin();
}

/** Signed-in landing page for the recipient's notification preferences. */
export function notificationPreferencesUrl(
  organizationId: string,
  organizationSlug?: string | null,
): string {
  const scope = organizationSlug?.trim() || organizationId;
  return `${notifyBaseUrl()}/organization/${scope}/notifications?view=preferences`;
}

/** Link detail page, where the per-link notification toggle lives. */
export function linkNotificationSettingsUrl(
  organizationId: string,
  linkId: string,
  organizationSlug?: string | null,
): string {
  const scope = organizationSlug?.trim() || organizationId;
  return `${notifyBaseUrl()}${getOrgLinkDetailUrl(scope, linkId)}`;
}

export function collectManageUrl(
  organizationId: string,
  organizationSlug?: string | null,
): string {
  const baseUrl = notifyBaseUrl();
  return organizationSlug
    ? `${baseUrl}/organization/${organizationSlug}/file-requests`
    : `${baseUrl}/organization/${organizationId}/file-requests`;
}

export function dataroomManageUrl(
  organizationId: string,
  dataRoomId: string,
  organizationSlug?: string | null,
): string {
  const baseUrl = notifyBaseUrl();
  return organizationSlug
    ? `${baseUrl}${roomUrlBySlug(organizationSlug, dataRoomId)}`
    : `${baseUrl}/organization/${organizationId}/datarooms/${dataRoomId}`;
}

/** Single visitor upload opens its Permissions tab, when available. */
export function reviewFileUrl(args: {
  organizationSlug: string | null | undefined;
  dataRoomId: string | null | undefined;
  documentId: string | null | undefined;
  operation: UploadBatchOperation;
}): string | null {
  const { organizationSlug, dataRoomId, documentId, operation } = args;
  if (
    !organizationSlug ||
    !dataRoomId ||
    !documentId ||
    operation === "delete"
  ) {
    return null;
  }
  return `${notifyBaseUrl()}${getOrgDocDetailUrl(organizationSlug, documentId, {
    tab: "permissions",
    dataroomId: dataRoomId,
  })}`;
}
