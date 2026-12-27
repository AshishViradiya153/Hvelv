import { logger, task } from "@trigger.dev/sdk/v3";

import { and, db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { ApiKey, Member, node, User } from "@hvelv/db/schema";

import { evictApiKeyActorCache } from "@/features/auth/server/api-key/actorCache";
import { alertOrgKeysOfMember } from "@/features/auth/server/api-key/management";
import { invalidateMembership } from "@/features/auth/server/session/gateway/membershipCache";
import {
  purgePersonalSpace,
  type PurgedPersonalDocument,
} from "@/lib/deletion/personalCleanup";
import { reassignContent } from "@/lib/deletion/reassignContent";
import { redis } from "@/lib/redis";
import { deleteDocFiles } from "@/lib/storage/deleteDocFiles";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { deleteImage } from "@/lib/storage/imageStore";
import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";

const TASK_MAX_DURATION_SEC = 300;

/** Ownership/admin check (Member.role authoritative); re-run inside final delete tx. */
async function deletionBlocker(
  client: DbOrTx,
  userId: string,
): Promise<"owns_organization" | "last_admin" | null> {
  const myMemberships = await client
    .select({ organizationId: Member.organizationId, role: Member.role })
    .from(Member)
    .where(eq(Member.userId, userId));
  if (myMemberships.some((m) => m.role === "owner")) {
    return "owns_organization";
  }
  for (const target of myMemberships.filter((m) => m.role === "admin")) {
    const holders = await client
      .select({ userId: Member.userId })
      .from(Member)
      .where(
        and(
          eq(Member.organizationId, target.organizationId),
          inArray(Member.role, ["owner", "admin"]),
        ),
      );
    if (new Set(holders.map((h) => h.userId)).size <= 1) {
      return "last_admin";
    }
  }
  return null;
}

export const deleteUser = task({
  id: "delete-user",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: { maxAttempts: 3 },
  run: async (payload: { userId: string; requestedByUserId: string }) => {
    const { userId, requestedByUserId } = payload;

    const user = await db.query.User.findFirst({
      columns: { id: true, image: true },
      where: { id: userId },
    });

    if (!user) {
      logger.warn("User not found for background delete", {
        userId,
        requestedByUserId,
      });
      return { skipped: true, reason: "not_found" as const };
    }

    // Pre-flight recheck BEFORE purge: gates may be stale (new owner/admin).
    const blocker = await deletionBlocker(db, userId);
    if (blocker) {
      logger.warn("Account delete aborted in pre-flight", {
        userId,
        requestedByUserId,
        blocker,
      });
      return { skipped: true, reason: blocker };
    }

    // File-deletion recovery depends on the Redis snapshot: without
    // Redis a mid-purge failure loses file keys permanently. Fail
    // closed (retry) instead of purging unrecoverably.
    if (redis == null) {
      throw new Error("delete-user requires Redis for file-deletion recovery");
    }

    if (user.image && isHostedImageUrl(user.image)) {
      // Strict: a swallowed failure deletes the user row while the avatar
      // bytes leak forever. Throwing retries while the row still exists;
      // S3 DeleteObject is idempotent on already-deleted keys.
      await deleteImage(user.image, { strict: true });
    }

    // Purge snapshots make file deletion recoverable: rows commit before
    // files delete, so a retry must not lose the keys (personal orgs are
    // derived from live rows that no longer exist after a failed run).
    const snapshotKey = `delete-user:${userId}:personal-files`;
    type PersonalFileSnapshot = Array<{
      organizationId: string;
      documents: PurgedPersonalDocument[];
    }>;
    const loadSnapshot = async (): Promise<PersonalFileSnapshot> =>
      redis == null
        ? []
        : ((await redis
            .get<PersonalFileSnapshot>(snapshotKey)
            .catch(() => null)) ?? []);
    const saveSnapshot = async (entries: PersonalFileSnapshot) => {
      if (redis == null) return;
      if (entries.length > 0) {
        await redis
          .set(snapshotKey, entries, { ex: 7 * 24 * 60 * 60 })
          .catch(() => undefined);
      } else {
        await redis.del(snapshotKey).catch(() => undefined);
      }
    };
    const deleteFilesWithRetries = async (
      organizationId: string,
      docs: PurgedPersonalDocument[],
    ) => {
      let result = await deleteDocFiles(organizationId, docs);
      for (let attempt = 1; result.error && attempt <= 3; attempt++) {
        logger.error("Failed to delete personal documents; retrying", {
          userId,
          organizationId,
          attempt,
          error: result.error,
        });
        await new Promise((resolve) => setTimeout(resolve, 5000 * attempt));
        result = await deleteDocFiles(organizationId, docs);
      }
      if (result.error) {
        throw new Error(
          `Failed to delete personal documents for org ${organizationId}: ${result.error}`,
        );
      }
    };
    let snapshot = await loadSnapshot();
    for (const entry of [...snapshot]) {
      await deleteFilesWithRetries(entry.organizationId, entry.documents);
      snapshot = snapshot.filter(
        (e) => e.organizationId !== entry.organizationId,
      );
      await saveSnapshot(snapshot);
    }

    // Private trees never transfer to the org owner: purge them per org first.
    const personalOrgs = await db
      .selectDistinct({ organizationId: node.organizationId })
      .from(node)
      .where(and(eq(node.ownerId, userId), eq(node.spaceType, "PERSONAL")));
    for (const row of personalOrgs) {
      const purgedDocs = await db.transaction((tx) =>
        purgePersonalSpace(tx, row.organizationId, userId),
      );
      if (purgedDocs.length > 0) {
        snapshot = [
          ...snapshot.filter((e) => e.organizationId !== row.organizationId),
          { organizationId: row.organizationId, documents: purgedDocs },
        ];
        await saveSnapshot(snapshot);
        await deleteFilesWithRetries(row.organizationId, purgedDocs);
        snapshot = snapshot.filter(
          (e) => e.organizationId !== row.organizationId,
        );
        await saveSnapshot(snapshot);
      }
    }

    await reassignContent(userId);

    // Explicit revocation beats (cascades alone leave caches stale):
    // read memberships first, then invalidate/sync per org below.
    const memberships = await db.query.Member.findMany({
      columns: { organizationId: true },
      where: { userId },
    });
    for (const { organizationId } of memberships) {
      await invalidateMembership({ userId, organizationId }).catch(
        (error: unknown) =>
          logger.error("Membership invalidation after account delete failed", {
            userId,
            organizationId,
            error: error instanceof Error ? error.message : String(error),
          }),
      );
      await queueSeatQuantitySync(organizationId).catch((error: unknown) =>
        logger.error("Seat sync after account delete failed", {
          userId,
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      await alertOrgKeysOfMember(organizationId, userId, "removed").catch(
        (error: unknown) =>
          logger.error("Org API key alert after account delete failed", {
            userId,
            organizationId,
            error: error instanceof Error ? error.message : String(error),
          }),
      );
    }
    const personalKeys = await db
      .select({ id: ApiKey.id })
      .from(ApiKey)
      .where(and(eq(ApiKey.actorUserId, userId), eq(ApiKey.owner, "personal")));
    for (const key of personalKeys) {
      await evictApiKeyActorCache(key.id).catch((error: unknown) =>
        logger.error("API key actor eviction after account delete failed", {
          userId,
          keyId: key.id,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }

    // Final recheck inside the delete tx: becoming owner/admin during the
    // purge window must abort atomically instead of stranding an org.
    await db.transaction(async (tx) => {
      const finalBlocker = await deletionBlocker(tx, userId);
      if (finalBlocker) {
        throw new Error(
          `Account delete aborted at final check: user is ${finalBlocker}`,
        );
      }
      await tx.delete(User).where(eq(User.id, userId));
    });

    logger.info("User deleted in background", {
      userId,
      requestedByUserId,
    });

    return { deleted: true as const, userId };
  },
});
