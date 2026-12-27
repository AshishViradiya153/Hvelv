import "server-only";

import { db } from "@hvelv/db";
import { dayKey } from "@hvelv/shared/lib/format";

import { featureAllowed } from "@/features/billing/server";
import { plain, ref } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import {
  resolveAdminIds,
  resolveOrgMemberIds,
} from "@/features/notifications/server/resolve";
import {
  encodeBody,
  type NotificationBodyKey,
} from "@/features/notifications/shared/bodies";
import {
  collectManageUrl,
  dataroomManageUrl,
  loadNotifyLink,
  reviewFileUrl,
  toAppPath,
} from "@/lib/emails/notifyLink";
import {
  resolveLinkAudience,
  resolveViewActor,
} from "@/lib/emails/notifyRecipients";
import type { UploadBatchOperation } from "@/lib/emails/uploadBatch";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

function orgBasics(organizationId: string) {
  return db.query.Organization.findFirst({
    columns: { slug: true, name: true },
    where: { id: organizationId },
  });
}

interface BatchEmit {
  linkId: string;
  organizationId: string;
  batchId: string;
  occurredAt: string;
  documentCount: number;
  /** Set for a one-file batch: the notification opens that file. */
  documentId?: string | null | undefined;
  operation?: UploadBatchOperation | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
}

export async function notifyUploadBatch(input: BatchEmit): Promise<void> {
  if (input.documentCount <= 0) return;
  const link = await loadNotifyLink(input.linkId, input.organizationId);
  const isCollect = link?.linkType === "FILE_REQUEST_LINK";
  const isDataroom = link?.linkType === "DATAROOM_LINK";
  if (
    !link ||
    !link.enableNotification ||
    !(await featureAllowed(input.organizationId, "linkNotify")) ||
    (!isCollect && !isDataroom)
  ) {
    return;
  }

  const [audience, roomMembers] = await Promise.all([
    resolveLinkAudience(db, {
      organizationId: input.organizationId,
      linkId: input.linkId,
    }),
    link.dataRoomId
      ? resolveOrgMemberIds(db, input.organizationId, link.dataRoomId)
      : Promise.resolve(null),
  ]);
  // Room-excluded members stay excluded even when they own the link.
  const roomMemberSet = roomMembers === null ? null : new Set(roomMembers);
  const recipients =
    roomMembers === null || roomMemberSet === null
      ? audience
      : audience.filter((id) => roomMemberSet.has(id));
  if (recipients.length === 0) return;

  const single = input.documentCount === 1;
  const linkName = link.name?.trim() || "Untitled Link";
  const manageLink =
    isDataroom && link.dataRoomId
      ? dataroomManageUrl(
          input.organizationId,
          link.dataRoomId,
          link.organization?.slug,
        )
      : collectManageUrl(input.organizationId, link.organization?.slug);
  const viewerLabel = plain(input.viewerName || input.viewerEmail || "Someone");
  const operation = input.operation ?? "create";
  const target = ref(linkName, "link", input.linkId);
  // Room uploads wait for review; a single file opens directly.
  const awaitsReview = Boolean(link.dataRoomId) && operation !== "delete";
  const uploadBodyKeys: Record<
    UploadBatchOperation,
    {
      single: NotificationBodyKey;
      batch: NotificationBodyKey;
      singlePending: NotificationBodyKey;
      batchPending: NotificationBodyKey;
    }
  > = {
    create: {
      single: "fileUploadedSingle",
      batch: "fileUploadedBatch",
      singlePending: "fileUploadedSinglePending",
      batchPending: "fileUploadedBatchPending",
    },
    replace: {
      single: "fileUpdatedSingle",
      batch: "fileUpdatedBatch",
      singlePending: "fileUpdatedSinglePending",
      batchPending: "fileUpdatedBatchPending",
    },
    version: {
      single: "fileUpdatedSingle",
      batch: "fileUpdatedBatch",
      singlePending: "fileUpdatedSinglePending",
      batchPending: "fileUpdatedBatchPending",
    },
    delete: {
      single: "fileDeletedSingle",
      batch: "fileDeletedBatch",
      singlePending: "fileDeletedSingle",
      batchPending: "fileDeletedBatch",
    },
  };
  const keys = uploadBodyKeys[operation];
  const uploadBodyKey = single
    ? awaitsReview
      ? keys.singlePending
      : keys.single
    : awaitsReview
      ? keys.batchPending
      : keys.batch;
  const fileLink = awaitsReview
    ? reviewFileUrl({
        organizationSlug: link.organization?.slug,
        dataRoomId: link.dataRoomId,
        documentId: input.documentId,
        operation,
      })
    : null;

  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: link.dataRoomId ?? null,
    kind: single ? "FILE_UPLOADED" : "UPLOAD_BATCH_DONE",
    userIds: recipients,
    body: encodeBody(
      uploadBodyKey,
      single
        ? { viewer: viewerLabel, target }
        : { viewer: viewerLabel, count: input.documentCount, target },
    ),
    deepLink: toAppPath(fileLink ?? manageLink),
    subscriptionKey: `link-upload:${input.linkId}`,
    actorUserId: await resolveViewActor(db, {
      organizationId: input.organizationId,
      viewerEmail: input.viewerEmail,
    }),
    dedupeKey: `upload:batch:${input.linkId}:${input.batchId}:${input.occurredAt}:${input.documentCount}`,
  });
}

export async function notifyCampaignDone(campaignId: string): Promise<void> {
  const campaign = await db.query.LinkInvitationCampaign.findFirst({
    columns: {
      id: true,
      organizationId: true,
      linkId: true,
      sentByUserId: true,
    },
    where: { id: campaignId },
    with: {
      Link: { columns: { id: true, name: true } },
    },
  });
  if (!campaign) return;

  const admins = await resolveAdminIds(db, campaign.organizationId);
  const recipients = [
    ...new Set([
      ...(campaign.sentByUserId ? [campaign.sentByUserId] : []),
      ...admins,
    ]),
  ];
  if (recipients.length === 0) return;

  const org = await orgBasics(campaign.organizationId);
  const slug = org?.slug ?? campaign.organizationId;

  await notifyUsers(db, {
    organizationId: campaign.organizationId,
    dataRoomId: null,
    kind: "CAMPAIGN_DONE",
    userIds: recipients,
    body: campaign.Link.name
      ? encodeBody("campaignDone", {
          name: ref(campaign.Link.name, "link", campaign.Link.id),
        })
      : null,
    deepLink: orgSettingsUrl(slug, "invitations"),
    dedupeKey: `campaign:done:${campaign.id}`,
  });
}

export async function notifyInviteBounced(input: {
  organizationId: string;
  email: string;
  /** Org-invite sender; link invites resolve the sender from the campaign. */
  inviterId?: string | null | undefined;
  referenceId: string;
}): Promise<number> {
  const org = await orgBasics(input.organizationId);
  if (!org) return 0;

  const admins = await resolveAdminIds(db, input.organizationId);
  const recipients = [...new Set([input.inviterId, ...admins])].filter(
    (id): id is string => !!id,
  );
  if (recipients.length === 0) return 0;

  return notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: null,
    kind: "INVITE_BOUNCED",
    userIds: recipients,
    body: encodeBody("inviteBounced", { email: plain(input.email) }),
    deepLink: orgSettingsUrl(org.slug, "invitations"),
    subscriptionKey: `invite:${input.referenceId}`,
    dedupeKey: `invite:bounced:${input.referenceId}`,
  });
}

export async function notifyMemberRoleChanged(
  organizationId: string,
  userId: string,
  role: string,
  actorUserId?: string | null,
): Promise<void> {
  const [org, roleTarget] = await Promise.all([
    orgBasics(organizationId),
    db.query.Member.findFirst({
      columns: { createdAt: true },
      where: { organizationId, userId },
    }),
  ]);
  if (!org) return;

  const slug = org.slug;

  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "MEMBER_ROLE_CHANGED",
    userIds: [userId],
    body: encodeBody("memberRoleChanged", { role: plain(role) }),
    deepLink: orgSettingsUrl(slug, "members"),
    actorUserId,
    dedupeKey: `member:role:${organizationId}:${userId}:${role}:${roleTarget?.createdAt.getTime() ?? dayKey()}`,
  });
}

export async function notifyMemberJoined(
  organizationId: string,
  userId: string,
): Promise<void> {
  const [member, org, admins, membership] = await Promise.all([
    db.query.User.findFirst({
      columns: { id: true, name: true, email: true },
      where: { id: userId },
    }),
    orgBasics(organizationId),
    resolveAdminIds(db, organizationId),
    db.query.Member.findFirst({
      columns: { createdAt: true },
      where: { organizationId, userId },
    }),
  ]);
  if (!member || !org) return;

  const recipients = [...new Set(admins.filter((id) => id !== userId))];
  if (recipients.length === 0) return;

  const name = member.name.trim() || member.email;
  await notifyUsers(db, {
    organizationId,
    dataRoomId: null,
    kind: "MEMBER_JOINED",
    userIds: recipients,
    body: encodeBody("memberJoined", {
      member: ref(name, "member", member.id),
      org: plain(org.name),
    }),
    deepLink: orgSettingsUrl(org.slug, "members"),
    actorUserId: member.id,
    dedupeKey: `member:joined:${organizationId}:${userId}:${membership?.createdAt.getTime() ?? dayKey()}`,
  });
}
