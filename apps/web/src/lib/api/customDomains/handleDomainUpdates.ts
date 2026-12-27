import "server-only";

import { randomUUID } from "node:crypto";

import { and, db, eq, exists, sql } from "@hvelv/db";
import { Domain, Link } from "@hvelv/db/schema";

import {
  emailRecipients,
  resolveAdminIds,
} from "@/features/notifications/server/resolve";
import { mutateOrgMetadata } from "@/features/organization/server/mutateOrgMetadata";
import { emitAudit } from "@/lib/audit/emitAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { sendDomainDeletedEmail } from "@/lib/emails/sendDomainDeleted";
import { sendDomainInvalidEmail } from "@/lib/emails/sendDomainInvalid";

type SentEmailClaim = { key: string; token: string; claimedAt: number };

const CLAIM_STALE_MS = 60 * 60 * 1000;

function parseSentClaims(
  metadata: Record<string, unknown>,
): Map<string, SentEmailClaim> {
  const claims = new Map<string, SentEmailClaim>();
  const stored = metadata["sentEmailClaims"];
  if (Array.isArray(stored)) {
    for (const entry of stored as unknown[]) {
      if (
        entry !== null &&
        typeof entry === "object" &&
        "key" in entry &&
        typeof entry.key === "string"
      ) {
        claims.set(entry.key, entry as SentEmailClaim);
      }
    }
  }
  return claims;
}

/** Atomic claim under the org row lock: token only for the first caller
 * (or a stale-claim takeover after 1h), so concurrent sweeps cannot both
 * send and a crashed sender cannot block the notice forever. */
async function claimSentEmail(
  organizationId: string,
  emailType: string,
): Promise<string | null> {
  const token = randomUUID();
  let claimedToken: string | null = null;
  await mutateOrgMetadata(organizationId, (metadata) => {
    const claims = parseSentClaims(metadata);
    const existing = claims.get(emailType);
    const now = Date.now();
    if (existing && now - existing.claimedAt < CLAIM_STALE_MS) return;
    claims.set(emailType, { key: emailType, token, claimedAt: now });
    metadata["sentEmailClaims"] = [...claims.values()];
    claimedToken = token;
  });
  return claimedToken;
}

/** Release a claim (token-matched) so a later sweep retries after failure. */
async function releaseSentEmail(
  organizationId: string,
  emailType: string,
  token: string,
): Promise<void> {
  await mutateOrgMetadata(organizationId, (metadata) => {
    const claims = parseSentClaims(metadata);
    if (claims.get(emailType)?.token !== token) return;
    claims.delete(emailType);
    metadata["sentEmailClaims"] = [...claims.values()];
  });
}

/** Invalid-domain upkeep: reminders at 14/28 days, delete at 30 days when no
 * links use the domain, plus primary-domain reassignment. */
export const handleDomainUpdates = async ({
  domain,
  createdAt,
  verified,
  changed,
  organizationId,
}: {
  domain: string;
  createdAt: Date;
  verified: boolean;
  primary: boolean;
  changed: boolean;
  organizationId: string;
}) => {
  if (changed) {
    console.warn(`Domain *${domain}* changed status to *${verified}*`);
  }

  if (verified) return;

  // Episode anchor: when this domain became invalid (stable across daily
  // re-checks), falling back to creation for rows predating the column.
  const anchorRow = await db.query.Domain.findFirst({
    columns: { invalidSince: true },
    where: { slug: domain, organizationId },
  });
  const invalidSince = anchorRow?.invalidSince ?? new Date(createdAt);
  const invalidDays = Math.floor(
    (new Date().getTime() - invalidSince.getTime()) / (1000 * 3600 * 24),
  );

  if (invalidDays < 14) return;

  const organization = await db.query.Organization.findFirst({
    columns: {
      id: true,
      name: true,
      slug: true,
    },
    where: { id: organizationId },
  });

  if (!organization) {
    console.warn(
      `Domain *${domain}* is invalid but not associated with any organization, skipping.`,
    );
    return;
  }

  // Email audience mirrors the in-app audience: security:domains holders
  // only, never every org member — and honors per-kind email preferences.
  const adminIds = await resolveAdminIds(db, organizationId);
  const allowedIds = await emailRecipients(db, {
    organizationId,
    kind: "DOMAIN_INVALID",
    userIds: adminIds,
  });
  const adminUsers =
    allowedIds.length > 0
      ? await db.query.User.findMany({
          columns: { email: true },
          where: { id: { in: allowedIds } },
        })
      : [];
  const emails = adminUsers
    .map((user) => user.email)
    .filter((email): email is string => !!email);
  // Episode epoch: stable while the domain stays invalid (the daily
  // sweep bumps updatedAt, so it can never anchor dedupe/claims).
  const epoch = String(invalidSince.getTime());

  if (invalidDays >= 30) {
    const linkCount = await db.$count(
      Link,
      and(
        eq(Link.organizationId, organizationId),
        exists(
          db
            .select({ one: sql`1` })
            .from(Domain)
            .where(
              and(
                eq(Domain.slug, domain),
                eq(Domain.organizationId, organizationId),
                eq(Domain.id, Link.domainId),
              ),
            ),
        ),
      ),
    );

    if (linkCount > 0) {
      console.warn(
        `Domain *${domain}* has been invalid for > 30 days but has links, skipping deletion.`,
      );
      return;
    }

    const { deletedDomainId, reassignedDomain } = await db.transaction(
      async (tx) => {
        let reassignedDomain: { id: string; slug: string } | null = null;
        // Same per-org primary lock as create/promote paths.
        await advisoryXactLock(tx, `domain:primary:${organizationId}`);
        const doomed = await tx.query.Domain.findFirst({
          columns: { id: true, verified: true, archived: true, primary: true },
          where: { organizationId, slug: domain },
        });
        // Re-read under the lock: the caller snapshot may be stale, and a
        // domain verified after the sweep's checks must never be deleted.
        if (!doomed || doomed.verified || doomed.archived) {
          return { deletedDomainId: null, reassignedDomain: null };
        }
        const deletedDomainId = doomed.id;
        const wasPrimary = doomed.primary;
        let anotherDomain = null;
        if (wasPrimary) {
          anotherDomain = await tx.query.Domain.findFirst({
            where: {
              organizationId,
              slug: { ne: domain },
              archived: false,
              verified: true,
            },
            orderBy: { createdAt: "asc" },
          });
        }

        const deleted = await tx
          .delete(Domain)
          .where(
            and(
              eq(Domain.organizationId, organizationId),
              eq(Domain.slug, domain),
              eq(Domain.verified, false),
            ),
          )
          .returning({ id: Domain.id });
        if (deleted.length === 0) {
          return { deletedDomainId: null, reassignedDomain: null };
        }

        if (wasPrimary && anotherDomain) {
          await tx
            .update(Domain)
            .set({ primary: false })
            .where(
              and(
                eq(Domain.organizationId, organizationId),
                eq(Domain.primary, true),
              ),
            );
          await tx
            .update(Domain)
            .set({ primary: true })
            .where(
              and(
                eq(Domain.organizationId, organizationId),
                eq(Domain.slug, anotherDomain.slug),
              ),
            );
          reassignedDomain = {
            id: anotherDomain.id,
            slug: anotherDomain.slug,
          };
        }
        return { deletedDomainId, reassignedDomain };
      },
    );

    if (!deletedDomainId) return;

    await emitAudit(
      {
        organizationId,
        action: "DOMAIN_DELETED",
        actor: { id: "system", name: "system", type: "SYSTEM" },
        targets: [
          {
            type: "domain",
            id: deletedDomainId,
            metadata: { name: domain },
          },
        ],
      },
      "domain-deleted",
    );
    if (reassignedDomain) {
      await emitAudit(
        {
          organizationId,
          action: "DOMAIN_PRIMARY_CHANGED",
          actor: { id: "system", name: "system", type: "SYSTEM" },
          targets: [
            {
              type: "domain",
              id: reassignedDomain.id,
              metadata: { name: reassignedDomain.slug },
            },
          ],
        },
        "domain-primary-changed",
      );
    }

    console.warn(
      `Domain *${domain}* has been invalid for > 30 days and has no links, deleted.`,
    );

    // Claim before send; channels independent (row already deleted).
    // Release on failure so a later sweep retries (row is gone, but the
    // notice itself must not be lost to a transient outage).
    const deletedEmailKey = `domainDeletedEmail:${domain}:${epoch}`;
    const deletedEmailKeyToken = await claimSentEmail(
      organizationId,
      deletedEmailKey,
    );
    if (deletedEmailKeyToken) {
      try {
        await sendDomainDeletedEmail({
          emails,
          domain,
          organizationSlug: organization.slug,
          epoch,
        });
      } catch (error) {
        console.error(
          `Failed to send domain deleted email for ${domain}:`,
          error,
        );
        await releaseSentEmail(
          organizationId,
          deletedEmailKey,
          deletedEmailKeyToken,
        );
      }
    }
    const deletedNotifyKey = `domainDeletedNotify:${domain}:${epoch}`;
    const deletedNotifyKeyToken = await claimSentEmail(
      organizationId,
      deletedNotifyKey,
    );
    if (deletedNotifyKeyToken) {
      try {
        const { emitCount, notifyDomainInvalid } =
          await import("@/features/notifications/server/emitters");
        // emitCount() reports exhausted retries as null instead of throwing;
        // 0 (no recipients / already delivered) keeps the claim marker.
        const sent = await emitCount("domain:deleted", () =>
          notifyDomainInvalid(organizationId, domain, 30),
        );
        if (sent === null) {
          await releaseSentEmail(
            organizationId,
            deletedNotifyKey,
            deletedNotifyKeyToken,
          );
        }
      } catch (error) {
        console.error(
          `Failed to send domain deleted in-app notification for ${domain}:`,
          error,
        );
        await releaseSentEmail(
          organizationId,
          deletedNotifyKey,
          deletedNotifyKeyToken,
        );
      }
    }

    return;
  }

  if (invalidDays >= 28) {
    const secondEmailKey = `secondDomainInvalidEmail:${domain}:${epoch}`;
    const secondEmailKeyToken = await claimSentEmail(
      organizationId,
      secondEmailKey,
    );
    if (secondEmailKeyToken) {
      try {
        await sendDomainInvalidEmail({
          emails,
          domain,
          organizationSlug: organization.slug,
          invalidDays,
          type: "second",
          epoch,
        });
        console.warn(
          `Domain *${domain}* is invalid for ${invalidDays} days, second reminder email sent.`,
        );
      } catch (error) {
        console.error(
          `Failed to send second reminder email for ${domain}:`,
          error,
        );
        await releaseSentEmail(
          organizationId,
          secondEmailKey,
          secondEmailKeyToken,
        );
      }
    }
    const secondNotifyKey = `domainInvalidNotify:${domain}:second:${epoch}`;
    const secondNotifyKeyToken = await claimSentEmail(
      organizationId,
      secondNotifyKey,
    );
    if (secondNotifyKeyToken) {
      try {
        const { emitCount, notifyDomainInvalid } =
          await import("@/features/notifications/server/emitters");
        const sent = await emitCount("domain:invalid", () =>
          notifyDomainInvalid(organizationId, domain, invalidDays),
        );
        if (sent === null) {
          await releaseSentEmail(
            organizationId,
            secondNotifyKey,
            secondNotifyKeyToken,
          );
        }
      } catch (error) {
        console.error(
          `Failed to send second in-app domain notification for ${domain}:`,
          error,
        );
        await releaseSentEmail(
          organizationId,
          secondNotifyKey,
          secondNotifyKeyToken,
        );
      }
    }
    return;
  }

  if (invalidDays >= 14) {
    const firstEmailKey = `firstDomainInvalidEmail:${domain}:${epoch}`;
    const firstEmailKeyToken = await claimSentEmail(
      organizationId,
      firstEmailKey,
    );
    if (firstEmailKeyToken) {
      try {
        await sendDomainInvalidEmail({
          emails,
          domain,
          organizationSlug: organization.slug,
          invalidDays,
          type: "first",
          epoch,
        });
        console.warn(
          `Domain *${domain}* is invalid for ${invalidDays} days, first reminder email sent.`,
        );
      } catch (error) {
        console.error(
          `Failed to send first reminder email for ${domain}:`,
          error,
        );
        await releaseSentEmail(
          organizationId,
          firstEmailKey,
          firstEmailKeyToken,
        );
      }
    }
    const firstNotifyKey = `domainInvalidNotify:${domain}:first:${epoch}`;
    const firstNotifyKeyToken = await claimSentEmail(
      organizationId,
      firstNotifyKey,
    );
    if (firstNotifyKeyToken) {
      try {
        const { emitCount, notifyDomainInvalid } =
          await import("@/features/notifications/server/emitters");
        const sent = await emitCount("domain:invalid", () =>
          notifyDomainInvalid(organizationId, domain, invalidDays),
        );
        if (sent === null) {
          await releaseSentEmail(
            organizationId,
            firstNotifyKey,
            firstNotifyKeyToken,
          );
        }
      } catch (error) {
        console.error(
          `Failed to send first in-app domain notification for ${domain}:`,
          error,
        );
        await releaseSentEmail(
          organizationId,
          firstNotifyKey,
          firstNotifyKeyToken,
        );
      }
    }
  }

  return;
};
