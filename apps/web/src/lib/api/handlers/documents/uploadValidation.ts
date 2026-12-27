import { findMissingTags } from "@/features/tags/server/findMissingTags";

import "server-only";

import { db, eq } from "@hvelv/db";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";

import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

export async function assertUploadFolderInOrg(
  organizationId: string,
  folderId: string | null,
): Promise<void> {
  if (!folderId) return;

  const folderRow = await db.query.node.findFirst({
    columns: { id: true, ownerId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, folderId),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  // enforces the same rule; the listing hides teammates' folders entirely).
  if (!folderRow) {
    throw new ApiError({
      code: "not_found",
      message: "Folder not found",
    });
  }
}

/** Every tag must belong to the org. Cap is the shared per-entity ceiling. */
export async function assertUploadTagsInOrg(
  organizationId: string,
  tagIds: string[],
): Promise<void> {
  if (tagIds.length > MAX_TAGS_PER_ENTITY) {
    throw new ApiError({
      code: "bad_request",
      message: `At most ${MAX_TAGS_PER_ENTITY} tags can be applied to a document.`,
    });
  }
  const missing = await findMissingTags(organizationId, tagIds);
  if (missing.length > 0) {
    // Name a bounded number of ids: the whole list would be a huge body.
    const named = missing.slice(0, 10);
    const rest = missing.length - named.length;
    throw new ApiError({
      code: "not_found",
      message: `Tag${missing.length > 1 ? "s" : ""} not found: ${named.join(", ")}${rest > 0 ? ` (+${rest} more)` : ""}`,
    });
  }
}
