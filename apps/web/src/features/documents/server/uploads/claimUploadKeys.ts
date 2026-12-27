import "server-only";

import { eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import { uploadAlreadyUsed } from "@/features/documents/server/uploads/assertKeyUnclaimed";
import { documentKeyLockKey } from "@/lib/db/lockKeys";
import { andAll } from "@/lib/db/sqlPredicates";
import { isObjectReferencedMany } from "@/lib/storage/isObjectReferenced";
import { isValidS3Key } from "@/lib/storage/s3Key";
import { resolveStoredSize } from "@/lib/storage/storedSize";

type ClaimScope =
  | { kind: "library" }
  | { kind: "dataroom"; dataRoomId: string }
  | { kind: "personal"; ownerId: string };

export async function claimUploadKeys(
  tx: DbOrTx,
  organizationId: string,
  keys: readonly (string | null | undefined)[],
  scope: ClaimScope = { kind: "library" },
): Promise<Map<string, typeof document.$inferSelect>> {
  const existing = new Map<string, typeof document.$inferSelect>();
  const wanted = [
    ...new Set(keys.filter((key): key is string => Boolean(key))),
  ];
  if (wanted.length === 0) return existing;

  const lockKeys = wanted.map((key) => documentKeyLockKey(organizationId, key));
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(k, 0))
        FROM (SELECT unnest(${sql.param(lockKeys)}::text[]) AS k ORDER BY 1) AS locked`,
  );

  const rows = await tx.query.document.findMany({
    where: {
      organizationId,
      status: "active",
      RAW: (t) => inArray(t.originalFilePath, wanted),
    },
    with: {
      nodes: {
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.status, "active"),
              eq(t.nodeType, "DOCUMENT"),
              scope.kind === "personal"
                ? eq(t.spaceType, "PERSONAL")
                : scope.kind === "dataroom"
                  ? eq(t.spaceType, "DATAROOM")
                  : eq(t.spaceType, "LIBRARY"),
              ...(scope.kind === "personal"
                ? [eq(t.ownerId, scope.ownerId)]
                : []),
              ...(scope.kind === "dataroom"
                ? [eq(t.dataRoomId, scope.dataRoomId)]
                : []),
            ),
        },
      },
    },
  });
  for (const row of rows) {
    if (row.originalFilePath && row.nodes.length > 0) {
      existing.set(row.originalFilePath, row);
    }
  }

  const unclaimed = wanted.filter((key) => !existing.has(key));
  if (unclaimed.length > 0) {
    const referenced = await isObjectReferencedMany(organizationId, unclaimed);
    if (referenced.size > 0) throw uploadAlreadyUsed();
    // Re-HEAD inside the lock: a concurrent finalizer that failed after
    // its own HEAD may have deleted the object as an orphan while this
    // tx queued behind it. Never claim bytes that no longer exist.
    const internal = unclaimed.filter((key) => isValidS3Key(key));
    await Promise.all(
      internal.map((key) =>
        resolveStoredSize({ organizationId, storageType: "S3_PATH", key }),
      ),
    );
  }
  return existing;
}
