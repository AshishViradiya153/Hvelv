import "server-only";

import { db } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import DocumentViewedNotification from "@hvelv/emails/templates/documentViewed";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { hashEmailAnchor } from "@/lib/emails/keys";
import {
  docViewMessageKey,
  notificationPreferencesUrl,
  resolveNotifyEnabled,
} from "@/lib/emails/notifyLink";
import {
  linkAudienceEmails,
  resolveViewActor,
} from "@/lib/emails/notifyRecipients";
import { isEmailEnabled } from "@/lib/emails/sender";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import { applyViewVelocityCap } from "@/lib/emails/velocityCap";
import { getAppUrl } from "@/lib/env/envAccessors";
import { roomUrlBySlug } from "@/lib/utils";

export interface SendDocViewedOptions {
  linkId: string;
  organizationId: string;
  documentName?: string | null | undefined;
  linkName: string;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  viewedAt?: Date | string | undefined;
}

export async function sendDocViewedEmail(
  params: SendDocViewedOptions,
): Promise<void> {
  const {
    linkId,
    organizationId,
    documentName,
    linkName,
    viewerEmail,
    viewerName,
    dataRoomId,
    viewedAt,
  } = params;

  if (!isEmailEnabled()) {
    console.warn("Email skipped (Resend not configured) - doc viewed:", {
      organizationId,
      linkId,
    });
    return;
  }

  if (process.env.NODE_ENV !== "production") {
    console.warn(`📧 [DEV] Would send document viewed notification`, {
      organizationId,
      linkId,
    });
    return;
  }

  const link = await db.query.Link.findFirst({
    columns: {
      enableNotification: true,
      documentId: true,
      dataRoomId: true,
      linkType: true,
    },
    where: { id: linkId, organizationId },
    with: {
      Organization: {
        columns: {
          name: true,
          slug: true,
        },
      },
      document_documentId: {
        columns: {
          name: true,
        },
      },
      dataRoom: {
        columns: {
          name: true,
        },
      },
    },
  });

  if (
    !link ||
    !resolveNotifyEnabled({
      linkEnableNotification: link.enableNotification,
    }) ||
    !(await featureAllowed(organizationId, "linkNotify"))
  ) {
    return;
  }

  const viewDataRoomId = dataRoomId || link.dataRoomId;
  const isDocumentFromDataroom = link.documentId && viewDataRoomId;
  const isDataroomLink =
    link.linkType === "DATAROOM_LINK" && link.dataRoomId && !link.documentId;
  const isDocumentLink =
    link.linkType === "DOCUMENT_LINK" && link.documentId && !viewDataRoomId;

  const emailKind: NotificationKind = isDataroomLink
    ? "VIEW_DATAROOM"
    : "VIEW_DOCUMENT";
  const viewerAddress = viewerEmail?.trim().toLowerCase();
  const actorUserId = await resolveViewActor(db, {
    organizationId,
    viewerEmail,
  });
  const baseUrl = getAppUrl();
  const organizationSlug = link.Organization?.slug;
  let viewLink: string;
  let notificationType: "document" | "dataroom" | "document_from_dataroom";

  if (isDocumentFromDataroom) {
    viewLink =
      organizationSlug && viewDataRoomId
        ? `${baseUrl}${roomUrlBySlug(organizationSlug, viewDataRoomId)}`
        : `${baseUrl}/organization/${organizationId}/datarooms/${viewDataRoomId}`;
    notificationType = "document_from_dataroom";
  } else if (isDataroomLink) {
    viewLink =
      organizationSlug && link.dataRoomId
        ? `${baseUrl}${roomUrlBySlug(organizationSlug, link.dataRoomId)}`
        : `${baseUrl}/organization/${organizationId}/datarooms/${link.dataRoomId}`;
    notificationType = "dataroom";
  } else if (isDocumentLink) {
    viewLink =
      organizationSlug && link.documentId
        ? `${baseUrl}/organization/${organizationSlug}/${link.documentId}`
        : `${baseUrl}/organization/${organizationId}/${link.documentId}`;
    notificationType = "document";
  } else {
    return;
  }

  const viewedAtDate = viewedAt ? new Date(viewedAt) : new Date();
  const messageKey = docViewMessageKey({ ...params, viewedAt: viewedAtDate });
  let recipientEmails = (
    await linkAudienceEmails(db, {
      organizationId,
      linkId,
      dataRoomId: viewDataRoomId ?? undefined,
      emailKind,
      actorUserId,
    })
  ).filter((e) => e.toLowerCase() !== viewerAddress);
  if (recipientEmails.length === 0) {
    return;
  }

  const cappedRecipients = await applyViewVelocityCap({
    linkId,
    messageKey,
    recipientEmails,
  });
  if (!cappedRecipients) return;
  recipientEmails = cappedRecipients;

  await sendLocalizedEach(recipientEmails, {
    organizationId,
    fromLocalPart: "notifications",
    listUnsubscribe: notificationPreferencesUrl(
      organizationId,
      link.Organization?.slug,
    ),
    idempotencyKeyFor: (to) => `${messageKey}:${hashEmailAnchor(to)}`,
    subject:
      notificationType === "dataroom"
        ? notifyMsgs.subjectDocViewedDataroom
        : notifyMsgs.subjectDocViewedDocument,
    render: ({ i18n, timeZone, hour12 }) => {
      const organizationName =
        link.Organization?.name.trim() ||
        i18n._(notifyMsgs.fallbackOrganization);
      const actualDocumentName =
        link.document_documentId?.name.trim() ||
        documentName?.trim() ||
        i18n._(notifyMsgs.fallbackDocument);
      const dataroomName =
        link.dataRoom?.name.trim() || i18n._(notifyMsgs.fallbackDataroom);

      return DocumentViewedNotification({
        i18n,
        notificationType,
        documentName: actualDocumentName,
        dataroomName:
          notificationType === "document_from_dataroom" ||
          notificationType === "dataroom"
            ? dataroomName
            : undefined,
        linkName,
        viewerEmail,
        viewerName,
        organizationName,
        viewLink,
        manageUrl: notificationPreferencesUrl(
          organizationId,
          link.Organization?.slug,
        ),
        viewedAt: viewedAtDate,
        timeZone,
        hour12,
      });
    },
  });
}
