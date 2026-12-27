import "server-only";

import { db } from "@hvelv/db";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import CollectActivity from "@hvelv/emails/templates/collectActivity";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { plain, ref } from "@/features/notifications/server/emitters/text";
import { notifyView } from "@/features/notifications/server/notify";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { collectViewerIdentity } from "@/features/notifications/shared/collectViewerIdentity";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import {
  collectManageUrl,
  docViewMessageKey,
  linkNotificationEnabled,
  linkNotificationSettingsUrl,
  loadNotifyLink,
  toAppPath,
} from "@/lib/emails/notifyLink";
import {
  resolveLinkAudienceEmails,
  resolveViewActor,
} from "@/lib/emails/notifyRecipients";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import { applyViewVelocityCap } from "@/lib/emails/velocityCap";

type CollectNotifyInput = {
  linkId: string;
  organizationId: string;
  viewerId?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  /** The visit's email proof at visit time; an unverified email is only a claim. */
  verified?: boolean | undefined;
  occurredAt?: Date | string | undefined;
};

export async function notifyCollect(params: CollectNotifyInput): Promise<void> {
  const {
    linkId,
    organizationId,
    viewerId,
    viewerEmail,
    viewerName,
    verified,
    occurredAt,
  } = params;

  const link = await loadNotifyLink(linkId, organizationId);

  if (
    !link ||
    link.linkType !== "FILE_REQUEST_LINK" ||
    !linkNotificationEnabled(link.enableNotification) ||
    !(await featureAllowed(organizationId, "linkNotify"))
  ) {
    return;
  }

  // One definition for every collect surface: an email counts only when the
  // visit proved it. Unverified claims never identify the actor.
  const identity = collectViewerIdentity({
    verified: verified === true,
    viewerEmail,
    viewerName,
  });
  const actorUserId = await resolveViewActor(db, {
    organizationId,
    viewerEmail: identity.email,
  });
  const { audienceUserIds: audienceIds, emails: audienceEmails } =
    await resolveLinkAudienceEmails(db, {
      organizationId,
      linkId,
      dataRoomId: link.dataRoomId,
      // Collect opens are view activity: honor the VIEWS email preference.
      emailKind: "VIEW_DOCUMENT",
      actorUserId,
    });
  const recipientEmails = audienceEmails.filter(
    (email) => !identity.email || email.toLowerCase() !== identity.email,
  );

  const occurredAtDate = occurredAt ? new Date(occurredAt) : new Date();
  // After the mail send so clean retries don't inflate the count; the
  // mail-failure path still writes it before rethrowing (no lost row).
  const writeInApp = async () => {
    if (audienceIds.length === 0) return;
    const viewerLabel = identity.label || "Someone";
    await notifyView(db, {
      organizationId,
      dataRoomId: link.dataRoomId ?? null,
      kind: "VIEW_DOCUMENT",
      userIds: audienceIds,
      body: encodeBody("collectOpened", {
        viewer: ref(viewerLabel, "viewer", null),
        target: plain(link.name?.trim() || "Untitled Link"),
      }),
      deepLink: toAppPath(
        collectManageUrl(organizationId, link.organization?.slug),
      ),
      actorUserId,
      subscriptionKey: `link-view:${linkId}`,
      dedupeKey: docViewMessageKey({
        linkId,
        viewerId,
        viewerEmail: identity.email,
        viewerName,
        viewedAt: occurredAtDate,
      }),
    });
  };

  if (recipientEmails.length === 0) {
    // No mail audience: fall through to the in-app write below.
  } else {
    const manageLink = collectManageUrl(
      organizationId,
      link.organization?.slug,
    );
    const manageNotificationsUrl = linkNotificationSettingsUrl(
      organizationId,
      linkId,
      link.organization?.slug,
    );
    const linkName = link.name?.trim() || "Untitled Link";

    const collectMessageKey = docViewMessageKey({
      linkId,
      viewerId,
      viewerEmail: identity.email,
      viewerName,
      viewedAt: occurredAtDate,
    });
    const cappedRecipients = await applyViewVelocityCap({
      linkId,
      messageKey: collectMessageKey,
      recipientEmails,
    });
    if (cappedRecipients) {
      try {
        await sendLocalizedEach(cappedRecipients, {
          organizationId,
          listUnsubscribe: manageNotificationsUrl,
          // One logical send per viewer/link/day (retries and cookie-loss
          // re-auths reuse it); per-recipient suffix keeps sends distinct.
          idempotencyKeyFor: (to) =>
            emailKey("collect-opened", collectMessageKey, hashEmailAnchor(to)),
          fromLocalPart: "notifications",
          subject: notifyMsgs.subjectCollectOpened,
          render: ({ i18n, timeZone, hour12 }) => {
            const organizationName =
              link.organization?.name.trim() ||
              i18n._(notifyMsgs.fallbackOrganization);

            return CollectActivity({
              i18n,
              linkName,
              viewerEmail: identity.email,
              viewerName,
              organizationName,
              manageLink,
              manageUrl: manageNotificationsUrl,
              occurredAt: occurredAtDate,
              timeZone,
              hour12,
            });
          },
        });
        console.warn(
          `✅ Collect opened notification sent to ${recipientEmails.length} recipient(s)`,
        );
      } catch (error) {
        console.error(`❌ Failed to send collect opened notification:`, error);
        await writeInApp().catch(() => undefined);
        throw error;
      }
    }
  }

  await writeInApp();
}
