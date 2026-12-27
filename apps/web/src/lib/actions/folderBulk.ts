"use server";

import { z } from "zod";

import { db, type DbOrTx } from "@hvelv/db";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
// Re-export via `from`, not a bare `export type { X }`: Turbopack miscompiles
// the bare form into a runtime reference -> "BulkFolderMap is not defined" SSR crash.
import {
  assertFolderUploadAllowed,
  assertPersonalSpace,
  runPlanAssert,
} from "@/features/billing/server/assertPlanLimit";
import { foldersWithParents } from "@/features/datarooms/server/access/dataroomBulkHelpers";
import {
  actionRoomActor,
  findDataroomUploadPolicy,
} from "@/features/datarooms/server/rooms/orgAccess";
import { resolveLibraryVisible } from "@/features/documents/shared/resolveLibraryVisible";
import {
  BULK_UPLOAD_FOLDER_LIMITS,
  normalizeFolderPaths,
  validateBulkFolderPaths,
  type BulkPathFailure,
} from "@/features/folders/server/bulk/bulkFolderPaths";
import { type BulkFolderMap } from "@/features/folders/server/bulk/bulkFolderResolve";
import {
  createFolderPathsInContext,
  findFoldersByPath,
} from "@/features/folders/server/paths/createFolderPaths";
import { syncNewContentLinkPerms } from "@/features/sharing/server/permissions/syncNewLinkPerms";
import { tagBelongsToOrg } from "@/features/tags/server/tagBelongsToOrg";
import { ApiError, fromZodError } from "@/lib/api/errors";
import { assertUploadFolderInOrg } from "@/lib/api/handlers/documents/uploadValidation";
import { auditFoldersCreated } from "@/lib/audit/dataroomAdminAudit";

import {
  folderCreateTargetError,
  folderSectionTargetError,
} from "./folderCreateGuards";

export type { BulkFolderMap } from "@/features/folders/server/bulk/bulkFolderResolve";
interface FoldersBulkUploadOptions {
  folderPaths: string[];
  destinationFolderId?: string | null | undefined;
  organizationId: string;
  dataRoomId?: string | null | undefined;
  isRoomRootUpload?: boolean | undefined;
  libraryVisible?: boolean | undefined;
  tagId?: string | undefined;
  intoSectionId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
}
const createFoldersBulkSchema = z.object({
  folderPaths: z.array(z.string()).max(BULK_UPLOAD_FOLDER_LIMITS.maxCount),
  destinationFolderId: z.string().nullable().optional(),
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema.nullable().optional(),
  isRoomRootUpload: z.boolean().optional(),
  libraryVisible: z.boolean().optional(),
  tagId: z.string().optional(),
  intoSectionId: z.string().nullable().optional(),
  space: z.enum(["library", "personal"]).optional(),
});
type DataroomFolderRow = {
  id: string;
  name: string;
  parentId: string | null;
};
/** Ancestor name chain (root → leaf) of a room folder; hierarchy is parentId,
 * names are walked transiently, never stored. */
async function roomDestinationChainNames(
  destinationFolderId: string,
  dataRoomId: string,
): Promise<string[]> {
  const { roomFolderBreadcrumbs } =
    await import("@/features/content/server/queries/rooms/roomBreadcrumbs");
  const crumbs = await roomFolderBreadcrumbs(destinationFolderId, dataRoomId);
  return crumbs
    .filter((crumb) => crumb.id !== null)
    .map((c) => c.name)
    .filter(Boolean);
}
/** Library anchor for a room destination; returns the leaf id (null at root). */
async function mirrorLibraryAnchorId(
  tx: DbOrTx,
  args: {
    organizationId: string;
    dataRoomId: string;
    destinationFolderId: string;
    ownerId: string;
  },
): Promise<string | null> {
  const names = await roomDestinationChainNames(
    args.destinationFolderId,
    args.dataRoomId,
  );
  if (names.length === 0) return null;
  // Segment-by-segment: a joined chain can exceed the 400-char bulk path
  // cap (deep room destinations), which silently mirrored at library root.
  let parentId: string | null = null;
  for (const name of names) {
    const ensured = await createFolderPathsInContext(
      tx,
      {
        kind: "library",
        organizationId: args.organizationId,
      },
      {
        paths: [name],
        ownerId: args.ownerId,
        reuseExisting: true,
        baseParentId: parentId,
      },
    );
    const id = ensured.folderByPath.get(name) ?? ensured.created[0]?.id ?? null;
    if (!id) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create the library mirror folder",
      });
    }
    parentId = id;
  }
  return parentId;
}
export const createFoldersBulkForUpload = withActionAuthAndOrg<
  FoldersBulkUploadOptions,
  {
    folderMap: BulkFolderMap;
    dataroomFolders?: DataroomFolderRow[] | undefined;
    failed: BulkPathFailure[];
  }
>(
  async (
    context: OrgActionContext,
    params: FoldersBulkUploadOptions,
  ): Promise<
    ActionOutcome<{
      folderMap: BulkFolderMap;
      dataroomFolders?: DataroomFolderRow[] | undefined;
      failed: BulkPathFailure[];
    }>
  > => {
    const parsed = createFoldersBulkSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }
    const {
      folderPaths,
      destinationFolderId = null,
      dataRoomId,
      isRoomRootUpload = false,
      libraryVisible: libraryVisibleOverride,
      tagId,
      intoSectionId = null,
      space = "library",
    } = parsed.data;
    const isPersonal = space === "personal";
    if (isPersonal && dataRoomId) {
      return {
        success: false,
        error: "Personal folders cannot also be placed in a data room",
      };
    }
    const sectionError = folderSectionTargetError({
      dataRoomId,
      intoSectionId,
    });
    if (sectionError) return { success: false, error: sectionError };
    const organizationId = context.organization.id;
    // 1. Validate before any DB work: structural limits fail the batch, per-path
    // issues are collected and the valid subset proceeds.
    const validation = validateBulkFolderPaths(folderPaths);
    const allFolderPaths = validation.validPaths; // every prefix, shallow-first
    const leafPaths = normalizeFolderPaths(folderPaths); // only the requested leaves
    const failed = [...validation.failed];
    const finalTagId = tagId?.trim() || undefined;
    if (
      isPersonal &&
      finalTagId &&
      !(await tagBelongsToOrg(organizationId, finalTagId))
    ) {
      return {
        success: false,
        error: "Tag is invalid for this organization",
      };
    }
    const targetError = folderCreateTargetError({ context, dataRoomId });
    if (targetError) return { success: false, error: targetError };
    if (destinationFolderId && !dataRoomId && !isPersonal) {
      try {
        await assertUploadFolderInOrg(organizationId, destinationFolderId);
      } catch (error) {
        return {
          success: false,
          error: error instanceof ApiError ? error.message : "Folder not found",
        };
      }
    }
    if (isPersonal) {
      const personalLimited = await runPlanAssert(() =>
        assertPersonalSpace(organizationId),
      );
      if (personalLimited) return personalLimited;
    }
    if (isPersonal && allFolderPaths.length > 0) {
      const existingPersonal = await findFoldersByPath(
        db,
        { kind: "personal", organizationId, ownerId: context.user.id },
        destinationFolderId,
        "active",
        allFolderPaths,
      );
      const personalNewCount = Math.max(
        0,
        allFolderPaths.length - existingPersonal.size,
      );
      const limited = await runPlanAssert(() =>
        assertFolderUploadAllowed(organizationId, personalNewCount),
      );
      if (limited) return limited;
    }
    if (isPersonal) {
      const personalResult = await db.transaction(async (tx) =>
        createFolderPathsInContext(
          tx,
          {
            kind: "personal",
            organizationId,
            ownerId: context.user.id,
          },
          {
            paths: allFolderPaths,
            ownerId: context.user.id,
            tagIds: finalTagId ? [finalTagId] : undefined,
            baseParentId: destinationFolderId,
          },
        ),
      );
      failed.push(...personalResult.failed);
      const folderMap: BulkFolderMap = {};
      for (const leaf of leafPaths) {
        const folderId = personalResult.folderByPath.get(leaf) ?? null;
        folderMap[leaf] = {
          libraryFolderId: folderId,
          roomFolderId: null,
          roomFolderName: null,
        };
      }
      return { success: true, data: { folderMap, failed } };
    }
    // Tag and room lookups are independent; fail fast on whichever is wrong.
    const [tagIsValid, room] = await Promise.all([
      finalTagId
        ? tagBelongsToOrg(organizationId, finalTagId)
        : Promise.resolve(true),
      findDataroomUploadPolicy(
        dataRoomId,
        organizationId,
        actionRoomActor(context),
      ),
    ]);
    if (!tagIsValid) {
      return {
        success: false,
        error: "Tag is invalid for this organization",
      };
    }
    if (dataRoomId && !room) {
      return {
        success: false,
        error: "Dataroom not found or access denied",
      };
    }
    const roomOnlyUploadsEnabled = room?.roomOnlyUploads;
    const shouldMirror =
      !dataRoomId ||
      (isRoomRootUpload &&
        resolveLibraryVisible(libraryVisibleOverride, roomOnlyUploadsEnabled));
    // 2. Billing pre-flight (fast fail; the real cap is claimed in step 4).
    // Only new folders count, so uploads into existing ones never block.
    if (shouldMirror && allFolderPaths.length > 0) {
      // Mirror paths are relative to the library anchor (destination's ancestor
      // name chain, or the root itself).
      const gateBaseNames =
        dataRoomId && destinationFolderId
          ? await roomDestinationChainNames(destinationFolderId, dataRoomId)
          : [];
      const gatePaths = allFolderPaths.map((allFolderPath) =>
        [...gateBaseNames, allFolderPath].filter(Boolean).join("/"),
      );
      // Room mirrors are rooted at the library root (the destination chain is
      // part of gatePaths); a plain library upload lands under the destination,
      // so resolve the preflight there too or existing folders are overcounted.
      const gateBaseParentId = dataRoomId ? null : destinationFolderId;
      const existingLibrary = await findFoldersByPath(
        db,
        { kind: "library", organizationId },
        gateBaseParentId,
        "active",
        gatePaths,
      );
      const libraryNewCount = Math.max(
        0,
        gatePaths.length - existingLibrary.size,
      );
      const limited = await runPlanAssert(() =>
        assertFolderUploadAllowed(organizationId, libraryNewCount),
      );
      if (limited) return limited;
    }
    // 3. Dataroom folders (room scope), one batched transaction.
    let dataroomResult:
      Awaited<ReturnType<typeof createFolderPathsInContext>> | undefined;
    // Room + library mirror share one transaction: a library cap failure
    // must not leave orphan room folders behind.
    let libraryResult:
      Awaited<ReturnType<typeof createFolderPathsInContext>> | undefined;
    await db.transaction(async (tx) => {
      if (dataRoomId) {
        dataroomResult = await createFolderPathsInContext(
          tx,
          { kind: "room", dataRoomId, organizationId },
          {
            paths: allFolderPaths,
            ownerId: context.user.id,
            tagIds: finalTagId ? [finalTagId] : undefined,
            baseParentId: destinationFolderId,
            intoSectionId,
          },
        );
        await syncNewContentLinkPerms({
          client: tx,
          dataRoomId,
          folders: dataroomResult.created.map((created) => ({
            roomFolderId: created.id,
            parentRoomFolderId: created.parentId,
          })),
        });
      }
      if (shouldMirror && allFolderPaths.length > 0) {
        let libraryBaseId: string | null = null;
        if (dataRoomId) {
          if (destinationFolderId) {
            libraryBaseId = await mirrorLibraryAnchorId(tx, {
              organizationId,
              dataRoomId,
              destinationFolderId,
              ownerId: context.user.id,
            });
          }
        } else {
          libraryBaseId = destinationFolderId;
        }
        libraryResult = await createFolderPathsInContext(
          tx,
          { kind: "library", organizationId },
          {
            paths: allFolderPaths,
            ownerId: context.user.id,
            tagIds: finalTagId ? [finalTagId] : undefined,
            baseParentId: libraryBaseId,
            intoSectionId: dataRoomId ? null : intoSectionId,
          },
        );
      }
    });
    if (dataRoomId && dataroomResult) {
      failed.push(...dataroomResult.failed);
      if (dataroomResult.created.length > 0) {
        // Post-commit audit: never report failure for an action that has
        // already committed (mirrors createFolderStructure's guard).
        try {
          auditFoldersCreated({
            organizationId,
            dataRoomId,
            user: context.user,
            folders: await foldersWithParents(
              dataRoomId,
              organizationId,
              dataroomResult.created.map((created) => ({
                id: created.id,
                name: created.name,
                parentId: created.parentId,
              })),
            ),
          });
        } catch (error) {
          console.error("Failed to audit folder creation:", error);
        }
      }
    }
    if (libraryResult) {
      failed.push(...libraryResult.failed);
    }
    // 5. Leaf-path → resolved folder ids, for document placement.
    const folderMap: BulkFolderMap = {};
    for (const leaf of leafPaths) {
      const roomFolder = dataroomResult?.foldersByPath.get(leaf);
      const libraryFolderId = libraryResult?.folderByPath.get(leaf) ?? null;
      folderMap[leaf] = {
        libraryFolderId,
        roomFolderId: roomFolder?.id ?? null,
        roomFolderName: roomFolder?.name ?? null,
      };
    }
    const dataroomFolders = dataroomResult
      ? Array.from(dataroomResult.foldersByPath.values())
      : undefined;
    return {
      success: true,
      data: {
        folderMap,
        dataroomFolders:
          dataroomFolders && dataroomFolders.length > 0
            ? dataroomFolders
            : undefined,
        failed,
      },
    };
  },
  { minRole: "member", personalExempt: true },
);
