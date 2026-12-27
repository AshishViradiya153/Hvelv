import "server-only";

import { msg } from "@lingui/core/macro";

import { db, eq } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth";
import type { ActionOutcome, OrgActionContext } from "@/features/auth/server";
import { assertPersonalSpace } from "@/features/billing/server";
import { createNode } from "@/features/content/server";
import {
  dataroomWritableError,
  foldersWithParents,
  lockWritableRoomTx,
} from "@/features/datarooms/server";
import {
  createFolderPathsInContext,
  type BulkCreatedFolder,
  type BulkFolderScope,
} from "@/features/folders/server/paths/createFolderPaths.ts";
import { resolveCreateFolderContext } from "@/features/folders/server/paths/resolveCreateFolderCtx.ts";
import {
  folderNodeTreeToPaths,
  normalizeFolderStructure,
  validateFolderTree,
  wrapFoldersAsRoot,
  type FolderLimits,
  type FolderNode,
} from "@/features/folders/shared/paths/folderStructure.ts";
import { syncNewContentLinkPerms } from "@/features/sharing/server";
import { ApiError, publicErrorMessage } from "@/lib/api/errors";
import {
  auditFoldersCreated,
  auditSectionsCreated,
} from "@/lib/audit/dataroomAdminAudit";
import type { ContentFilter } from "@/lib/constants";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { buildObjectDispatchBatch } from "@/lib/webhooks/objectDispatch";

type CreateFolderStructureParams = {
  structure: FolderNode;
  limits: FolderLimits;
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | null | undefined;
  tagId?: string | undefined;
  space?: "library" | "personal" | undefined;
  intoSectionId?: string | null | undefined;
  failureMessage: string;
};

type CreateFolderStructureResult = {
  createdCount: number;
  createdSectionCount: number;
  rootFolderIds: string[];
};

/** One atomic creation path for imports: name collisions auto-rename, existing nodes stay. */
export async function createFolderStructureAction(
  context: OrgActionContext,
  params: CreateFolderStructureParams,
): Promise<ActionOutcome<CreateFolderStructureResult>> {
  const {
    structure,
    limits,
    parentFolderId = null,
    activeFilter = "organization",
    dataRoomId = null,
    tagId,
    failureMessage,
  } = params;

  let normalized: FolderNode;
  let check: ReturnType<typeof validateFolderTree>;
  const translate = await serverMsgTranslator();
  try {
    normalized = normalizeFolderStructure(structure);
    check = validateFolderTree(normalized, translate, limits);
  } catch (error) {
    return {
      success: false,
      error: `Invalid folder structure: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  if (check.errors.length > 0) {
    return {
      success: false,
      error: `Invalid folder structure: ${check.errors.join("; ")}`,
    };
  }

  if (check.folderCount + check.sectionCount === 0) {
    return {
      success: false,
      error: "Folder structure must contain at least one folder",
    };
  }

  const hasSections = (normalized.children ?? []).some(
    (child) => child.kind === "section",
  );
  if (hasSections && !dataRoomId) {
    return {
      success: false,
      error: translate(msg`Sections are only available in datarooms.`),
    };
  }
  if (hasSections && params.intoSectionId) {
    return {
      success: false,
      error: translate(msg`Sections cannot be added inside another section.`),
    };
  }

  const resolved = await resolveCreateFolderContext(context, {
    parentFolderId,
    activeFilter,
    dataRoomId,
    tagId,
    space: params.space,
    ownerId: context.user.id,
  });

  if (!resolved.ok) {
    return { success: false, error: resolved.error };
  }

  const { organization, parentId, finalTagId, folderRowListDbStatus } =
    resolved.ctx;

  if (params.space === "personal" && dataRoomId) {
    return {
      success: false,
      error: "Personal space cannot be combined with a dataroom",
    };
  }

  try {
    const result = await db.transaction(async (tx) => {
      if (dataRoomId) {
        const roomError = await dataroomWritableError(
          dataRoomId,
          organization.id,
          {
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          },
        );
        if (roomError) {
          throw new ApiError({ code: "conflict", message: roomError });
        }
        // Same pre-insert archive lock as single folder/section creation.
        await lockWritableRoomTx(tx, dataRoomId, organization.id);
      }
      if (params.space === "personal" && !dataRoomId) {
        await assertPersonalSpace(organization.id);
      }

      const scope: BulkFolderScope = dataRoomId
        ? { kind: "room", dataRoomId, organizationId: organization.id }
        : params.space === "personal"
          ? {
              kind: "personal",
              organizationId: organization.id,
              ownerId: context.user.id,
            }
          : { kind: "library", organizationId: organization.id };
      const createdFolders: BulkCreatedFolder[] = [];
      const createdSections: Array<{ id: string; name: string }> = [];
      const baseSectionId = params.intoSectionId ?? undefined;

      const createFolderGroup = (paths: string[], intoSectionId?: string) =>
        createFolderPathsInContext(tx, scope, {
          paths,
          ownerId: context.user.id,
          tagIds: finalTagId ? [finalTagId] : undefined,
          status: folderRowListDbStatus,
          reuseExisting: false,
          baseParentId: parentId ?? null,
          intoSectionId,
          strict: true,
        });

      for (const child of normalized.children ?? []) {
        if (child.kind === "section") {
          if (!dataRoomId) {
            throw new ApiError({
              code: "bad_request",
              message: "Sections are only available in datarooms",
            });
          }
          const sectionId = await createNode(tx, {
            scope: {
              spaceType: "DATAROOM",
              dataRoomId,
              organizationId: organization.id,
            },
            nodeType: "SECTION",
            parentId: parentId ?? null,
            name: child.name,
            status: folderRowListDbStatus,
            actorId: context.user.id,
            nameMode: "auto",
          });
          const row = await tx.query.node.findFirst({
            columns: { name: true },
            where: { RAW: (t) => eq(t.id, sectionId) },
          });
          createdSections.push({
            id: sectionId,
            name: row?.name ?? child.name,
          });
          if (child.children?.length) {
            const created = await createFolderGroup(
              folderNodeTreeToPaths(wrapFoldersAsRoot(child.children)),
              sectionId,
            );
            createdFolders.push(...created.created);
          }
          continue;
        }

        const created = await createFolderGroup(
          folderNodeTreeToPaths(child),
          baseSectionId,
        );
        createdFolders.push(...created.created);
      }

      if (dataRoomId && createdFolders.length > 0) {
        // Same transaction as the folders: see syncNewContentLinkPerms.
        await syncNewContentLinkPerms({
          client: tx,
          dataRoomId,
          folders: createdFolders.map((folder) => ({
            roomFolderId: folder.id,
            parentRoomFolderId: folder.parentId,
          })),
        });
        await buildObjectDispatchBatch({
          tx,
          organizationId: organization.id,
          object: "folder",
          action: "created",
          subjects: createdFolders.map((folder) => ({
            kind: "folder",
            id: folder.id,
            name: folder.name,
          })),
          userId: context.user.id,
        });
      }
      return { created: createdFolders, createdSections };
    });

    if (dataRoomId && result.createdSections.length > 0) {
      try {
        auditSectionsCreated({
          organizationId: organization.id,
          dataRoomId,
          user: context.user,
          sections: result.createdSections,
        });
      } catch (error) {
        console.error(
          "[folder:structure] Post-commit section audit failed:",
          error,
        );
      }
    }

    if (dataRoomId && result.created.length > 0) {
      try {
        auditFoldersCreated({
          organizationId: organization.id,
          dataRoomId,
          user: context.user,
          folders: await foldersWithParents(
            dataRoomId,
            organization.id,
            result.created.map((folder) => ({
              id: folder.id,
              name: folder.name,
              parentId: folder.parentId,
            })),
          ),
        });
      } catch (error) {
        console.error("[folder:structure] Post-commit audit failed:", error);
      }
    }

    return {
      success: true,
      data: {
        createdCount: result.created.length,
        createdSectionCount: result.createdSections.length,
        rootFolderIds: result.created.flatMap((folder) =>
          folder.parentId === parentId ? [folder.id] : [],
        ),
      },
    };
  } catch (error) {
    return {
      success: false,
      error: publicErrorMessage(error, failureMessage, "folder:structure"),
    };
  }
}
