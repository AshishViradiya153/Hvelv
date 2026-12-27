import "server-only";

import { and, asc, db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { Tag } from "@hvelv/db/schema";

import { ApiError } from "@/lib/api/errors";
import { isUuid } from "@/lib/utils/isUuid";

/** Tag ids reach actions as client input; return the ones outside the org. */
export async function findMissingTags(
  organizationId: string,
  tagIds: readonly string[],
  tx: DbOrTx = db,
): Promise<string[]> {
  const unique = [...new Set(tagIds)];
  if (unique.length === 0) return [];

  // Malformed ids never reach the uuid query; they stay "missing" so
  // callers surface their intended validation error, not a cast failure.
  const validIds = unique.filter(isUuid);
  if (validIds.length === 0) return unique;
  const rows = await tx.query.Tag.findMany({
    columns: { id: true },
    where: { organizationId, id: { in: validIds } },
  });
  const found = new Set(rows.map((row) => row.id));
  return unique.filter((id) => !found.has(id));
}

/** Lock the tag rows for the duration of an assignment transaction. */
export async function lockTagsTx(
  tx: DbOrTx,
  organizationId: string,
  tagIds: readonly string[],
): Promise<string[]> {
  const unique = [...new Set(tagIds)];
  if (unique.length === 0) return [];
  const validIds = unique.filter(isUuid);
  if (validIds.length === 0) return [];
  const rows = await tx
    .select({ id: Tag.id })
    .from(Tag)
    .where(
      and(eq(Tag.organizationId, organizationId), inArray(Tag.id, validIds)),
    )
    // Canonical row-lock order (by id) so concurrent assignment/delete
    // transactions cannot deadlock on scan-defined lock ordering.
    .orderBy(asc(Tag.id))
    .for("share");
  return rows.map((row) => row.id);
}

/** Lock + assert every tag id belongs to the org; throws bad_request listing nothing (message only) otherwise. */
export async function assertTagsInOrgTx(
  tx: DbOrTx,
  organizationId: string,
  tagIds: readonly string[],
  message = "Some tags are invalid for this organization",
): Promise<void> {
  if (tagIds.length === 0) return;
  const found = new Set(await lockTagsTx(tx, organizationId, tagIds));
  if (tagIds.some((tagId) => !found.has(tagId))) {
    throw new ApiError({ code: "bad_request", message });
  }
}
