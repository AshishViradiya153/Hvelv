import "server-only";

import { db } from "@hvelv/db";
import { dayKey } from "@hvelv/shared/lib/format";

import { featureAllowed } from "@/features/billing/server";
import { ref } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import {
  encodeBody,
  type NotificationBodyKey,
} from "@/features/notifications/shared/bodies";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import {
  resolveLinkAudience,
  resolveLinkAudiencesBatch,
} from "@/lib/emails/notifyRecipients";
import { getOrgLinkDetailUrl } from "@/lib/utils/routes/orgLinkRoutes";

const DISABLED_BODY_KEYS = {
  deactivated: "linkDeactivated",
  archived: "linkArchived",
  revoked: "linkRevoked",
} as const satisfies Record<string, NotificationBodyKey>;

/** Dead links stay silent on re-enable; revokes coalesce per link/day. */
export async function notifyLinkDisabled(input: {
  organizationId: string;
  linkId: string;
  action: keyof typeof DISABLED_BODY_KEYS;
  actorUserId?: string | null | undefined;
}): Promise<void> {
  if (!(await featureAllowed(input.organizationId, "linkNotify"))) return;
  const link = await db.query.Link.findFirst({
    columns: { id: true, name: true, dataRoomId: true, updatedAt: true },
    where: { id: input.linkId, organizationId: input.organizationId },
    with: { Organization: { columns: { slug: true } } },
  });
  if (!link) return;

  const recipients = await resolveLinkAudience(db, {
    organizationId: input.organizationId,
    linkId: input.linkId,
  });
  if (recipients.length === 0) return;

  const name = ref(link.name || "Untitled Link", "link", link.id);
  // Epoch by the link's last transition: disable->enable->disable same
  // day must notify again (day-key collisions were swallowed).
  const day = String(new Date(link.updatedAt).getTime());
  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: link.dataRoomId ?? null,
    kind: "LINK_DISABLED",
    userIds: recipients,
    body: encodeBody(DISABLED_BODY_KEYS[input.action], { name }),
    deepLink: getOrgLinkDetailUrl(
      link.Organization?.slug ?? input.organizationId,
      link.id,
    ),
    actorUserId: input.actorUserId,
    subscriptionKey: `link-disabled:${input.linkId}`,
    // Revokes coalesce per link/day (revoke paths may not touch the link
    // row, so Link.updatedAt is not a reliable epoch for them); toggles
    // key by action + transition time.
    dedupeKey:
      input.action === "revoked"
        ? `link:revoked:${input.linkId}:${dayKey()}`
        : `link:disabled:${input.linkId}:${input.action}:${day}`,
  });
}

export type LinkExpiryRow = {
  id: string;
  name: string | null;
  organizationId: string;
  dataRoomId: string | null;
  expiresAt: Date | null;
  slug: string | null;
  isArchived?: boolean | undefined;
  isActive?: boolean | undefined;
};

/** Shared fan-out: one audience lookup, bounded concurrency, aggregate failure. */
async function notifyLinkBatch(
  links: LinkExpiryRow[],
  label: "link-expiry" | "link-expired",
  emit: (link: LinkExpiryRow, recipients: string[]) => Promise<void>,
): Promise<number> {
  if (links.length === 0) return 0;

  // Expiry notices honour the same per-org linkNotify gate as every other
  // link emitter; one billing check per organization per sweep page.
  const gateByOrg = new Map<string, boolean>();
  const gated: LinkExpiryRow[] = [];
  for (const link of links) {
    let allowed = gateByOrg.get(link.organizationId);
    if (allowed === undefined) {
      allowed = await featureAllowed(link.organizationId, "linkNotify");
      gateByOrg.set(link.organizationId, allowed);
    }
    if (allowed) gated.push(link);
  }
  if (gated.length === 0) return 0;

  const audiences = await resolveLinkAudiencesBatch(
    db,
    gated.map((link) => ({
      linkId: link.id,
      organizationId: link.organizationId,
    })),
  );

  const outcomes = await mapWithConcurrency(gated, 8, async (link) => {
    try {
      const recipients = audiences.get(link.id) ?? [];
      if (recipients.length > 0) await emit(link, recipients);
      return true;
    } catch (error) {
      console.error(`notifyLinks ${label} item failed`, {
        linkId: link.id,
        error: error instanceof Error ? error.name : "unknown",
      });
      return false;
    }
  });

  const failed = outcomes.filter((ok) => !ok).length;
  if (failed > 0) {
    throw new Error(
      `${failed} of ${gated.length} ${label} notifications failed`,
    );
  }
  return gated.length;
}

export async function notifyLinksExpiringBatch(
  links: LinkExpiryRow[],
): Promise<number> {
  const valid = links.filter(
    (link) =>
      link.organizationId &&
      link.expiresAt &&
      !link.isArchived &&
      link.isActive !== false,
  );
  return notifyLinkBatch(valid, "link-expiry", async (link, recipients) => {
    const expiresAt = link.expiresAt ?? new Date();
    const days = Math.max(
      0,
      Math.ceil((expiresAt.getTime() - Date.now()) / 86_400_000),
    );
    const name = ref(link.name || "Untitled Link", "link", link.id);
    await notifyUsers(db, {
      organizationId: link.organizationId,
      dataRoomId: link.dataRoomId ?? null,
      kind: "LINK_EXPIRING",
      userIds: recipients,
      body:
        days === 0
          ? encodeBody("linkExpiringToday", { name })
          : encodeBody("linkExpiring", { days, name }),
      deepLink: getOrgLinkDetailUrl(link.slug ?? link.organizationId, link.id),
      subscriptionKey: `link-expiring:${link.id}`,
      dedupeKey: `link:expiring:${link.id}:${dayKey(new Date())}`,
    });
  });
}

export async function notifyLinksExpiredBatch(
  links: LinkExpiryRow[],
): Promise<number> {
  const valid = links.filter((link) => link.organizationId);
  return notifyLinkBatch(valid, "link-expired", async (link, recipients) => {
    const name = ref(link.name || "Untitled Link", "link", link.id);
    await notifyUsers(db, {
      organizationId: link.organizationId,
      dataRoomId: link.dataRoomId ?? null,
      kind: "LINK_EXPIRED",
      userIds: recipients,
      body: encodeBody("linkExpired", { name }),
      deepLink: getOrgLinkDetailUrl(link.slug ?? link.organizationId, link.id),
      subscriptionKey: `link-expired:${link.id}`,
      dedupeKey: `link:expired:${link.id}:${dayKey(link.expiresAt ?? new Date())}`,
    });
  });
}
