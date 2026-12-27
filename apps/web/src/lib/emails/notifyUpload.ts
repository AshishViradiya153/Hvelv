import "server-only";

import { db } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";
import { notifyMsgs as messages } from "@hvelv/emails/lib/notifyMessages";
import UploadActivity from "@hvelv/emails/templates/uploadActivity";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { hashEmailAnchor } from "@/lib/emails/keys";
import {
  collectManageUrl,
  dataroomManageUrl,
  linkNotificationEnabled,
  loadNotifyLink,
  notificationPreferencesUrl,
  reviewFileUrl,
} from "@/lib/emails/notifyLink";
import {
  linkAudienceEmails,
  resolveViewActor,
} from "@/lib/emails/notifyRecipients";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import type { UploadBatchOperation } from "@/lib/emails/uploadBatch";

export type UploadNotifyInput = {
  linkId: string;
  organizationId: string;
  documentCount: number;
  documentName?: string | null | undefined;
  documentNames?: string[] | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  occurredAt?: Date | string | undefined;
  operation?: UploadBatchOperation | undefined;
  requestTitle?: string | null | undefined;
  /** Set for a one-file batch: the email opens that file. */
  documentId?: string | null | undefined;
};

export async function notifyUpload(params: UploadNotifyInput): Promise<void> {
  const {
    linkId,
    organizationId,
    documentCount,
    documentName,
    documentNames,
    viewerEmail,
    viewerName,
    occurredAt,
    operation = "create",
    requestTitle,
    documentId,
  } = params;
  const requestLabel = requestTitle?.trim() || null;

  if (documentCount <= 0) return;

  const link = await loadNotifyLink(linkId, organizationId);

  const isCollect = link?.linkType === "FILE_REQUEST_LINK";
  const isDataroom = link?.linkType === "DATAROOM_LINK";

  if (
    !link ||
    !linkNotificationEnabled(link.enableNotification) ||
    !(await featureAllowed(organizationId, "linkNotify")) ||
    (!isCollect && !isDataroom)
  ) {
    return;
  }

  // Link-interested parties only, never the uploader; file count picks the kind.
  const emailKind: NotificationKind =
    documentCount > 1 ? "UPLOAD_BATCH_DONE" : "FILE_UPLOADED";
  const viewerAddress = viewerEmail?.trim().toLowerCase();
  const actorUserId = await resolveViewActor(db, {
    organizationId,
    viewerEmail,
  });
  const organizationSlug = link.organization?.slug;
  const linkName = link.name?.trim() || "Untitled Link";
  const dataroomName = link.dataRoom?.name.trim() || null;
  const occurredAtDate = occurredAt ? new Date(occurredAt) : new Date();
  const isSingle = documentCount === 1;

  const manageLink =
    reviewFileUrl({
      organizationSlug,
      dataRoomId: link.dataRoomId,
      documentId: isSingle ? documentId : null,
      operation,
    }) ??
    (isDataroom && link.dataRoomId
      ? dataroomManageUrl(organizationId, link.dataRoomId, organizationSlug)
      : collectManageUrl(organizationId, organizationSlug));

  const recipientEmails = (
    await linkAudienceEmails(db, {
      organizationId,
      linkId,
      dataRoomId: link.dataRoomId,
      emailKind,
      actorUserId,
    })
  ).filter((e) => e.toLowerCase() !== viewerAddress);
  if (recipientEmails.length === 0) {
    return;
  }

  if (process.env.NODE_ENV !== "production") {
    return;
  }

  const collectSubject =
    operation === "replace"
      ? isSingle
        ? messages.subjectCollectReplaced
        : messages.subjectCollectReplacedMany
      : operation === "version"
        ? isSingle
          ? messages.subjectCollectVersion
          : messages.subjectCollectVersionMany
        : operation === "delete"
          ? isSingle
            ? messages.subjectCollectDeleted
            : messages.subjectCollectDeletedMany
          : isSingle
            ? messages.subjectCollectUploaded
            : messages.subjectCollectUploadedMany;

  const dataroomSubject =
    requestLabel && operation === "create"
      ? isSingle
        ? messages.subjectSubmitted
        : messages.subjectSubmittedMany
      : isSingle
        ? messages.subjectDataroomUploaded
        : messages.subjectDataroomUploadedMany;

  await sendLocalizedEach(recipientEmails, {
    organizationId,
    fromLocalPart: "notifications",
    listUnsubscribe: notificationPreferencesUrl(
      organizationId,
      organizationSlug,
    ),
    idempotencyKeyFor: (to) =>
      `upload:${linkId}:${occurredAtDate.toISOString()}:${documentCount}:${hashEmailAnchor(to)}`,
    subject: isDataroom ? dataroomSubject : collectSubject,
    render: ({ i18n, timeZone, hour12 }) => {
      const organizationName =
        link.organization?.name.trim() || i18n._(messages.fallbackOrganization);

      return UploadActivity({
        i18n,
        source: isDataroom ? "dataroom" : "collect",
        documentCount,
        documentName: documentName?.trim() || undefined,
        documentNames,
        linkName,
        dataroomName: dataroomName ?? undefined,
        viewerEmail,
        viewerName,
        organizationName,
        manageLink,
        manageUrl: notificationPreferencesUrl(organizationId, organizationSlug),
        occurredAt: occurredAtDate,
        timeZone,
        hour12,
        operation: isCollect ? operation : "create",
        requestTitle: isDataroom ? (requestLabel ?? undefined) : undefined,
      });
    },
  });
}
