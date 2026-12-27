"use server";

import { z } from "zod";

import { db, eq, inArray } from "@hvelv/db";
import {
  dataroomIdSchema,
  folderIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { addFoldersWithContents } from "@/features/datarooms/server/ordering/addFolders";
import { addDataroomDocsCore } from "@/features/datarooms/server/rooms/dataroomCrud";
import {
  actionRoomActor,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import {
  assertDocsActiveInRoom,
  finalizeFolderMoveTx,
  hideDocsFromLibraryTx,
} from "@/features/datarooms/server/transfer/moveFromLibrary";
import {
  auditDocsAdded,
  auditDocsRestored,
  auditFoldersCreated,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";

const docsSchema = z.object({
  documentIds: z
    .array(z.string())
    .min(1, "At least one document ID is required")
    .max(500, "Too many documents")
    .transform((ids) => [...new Set(ids)]),
  dataRoomId: dataroomIdSchema,
  folderId: folderIdSchema.nullable().optional(),
  organizationId: organizationIdSchema,
  hideFromLibrary: z.boolean().optional(),
});

interface DocsOptions {
  documentIds: string[];
  dataRoomId: string;
  folderId?: string | null | undefined;
  organizationId: string;
  hideFromLibrary?: boolean | undefined;
}

export const addDocs = withActionAuthAndOrg<
  DocsOptions,
  { promptDocumentIds: string[] }
>(
  async (
    context: OrgActionContext,
    params: DocsOptions,
  ): Promise<ActionOutcome<{ promptDocumentIds: string[] }>> => {
    const validated = docsSchema.parse(params);

    const organizationId = context.organization.id;

    const writableError = await dataroomWritableError(
      validated.dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    const personalPlacement = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.documentId, validated.documentIds),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "PERSONAL"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    });
    if (personalPlacement) {
      return {
        success: false,
        error: "Personal content cannot be linked to a dataroom",
      };
    }
    if (writableError) {
      return {
        success: false,
        error: writableError,
      };
    }

    let result: Awaited<ReturnType<typeof addDataroomDocsCore>> | undefined;
    if (validated.hideFromLibrary) {
      try {
        await db.transaction(async (tx) => {
          result = await addDataroomDocsCore({
            organizationId,
            dataRoomId: validated.dataRoomId,
            documentIds: validated.documentIds,
            folderId: validated.folderId ?? null,
            actor: {
              id: context.user.id,
              name: context.user.name || null,
              email: context.user.email,
              scope: contentScopeForRole(context.role),
            },
            client: tx,
          });
          if (result.ok) {
            const hideResult = await hideDocsFromLibraryTx(
              tx,
              organizationId,
              validated.documentIds,
            );
            if (!hideResult.ok) {
              throw new Error(hideResult.error);
            }
          } else if (result.error === "noop") {
            const roomCheck = await assertDocsActiveInRoom(
              validated.dataRoomId,
              validated.documentIds,
            );
            if (!roomCheck.ok) throw new Error(roomCheck.error);
            const hideResult = await hideDocsFromLibraryTx(
              tx,
              organizationId,
              validated.documentIds,
            );
            if (!hideResult.ok) {
              throw new Error(hideResult.error);
            }
          }
        });
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error && error.message
              ? error.message
              : "Items were added but could not be removed from All Documents",
        };
      }
    } else {
      result = await addDataroomDocsCore({
        organizationId,
        dataRoomId: validated.dataRoomId,
        documentIds: validated.documentIds,
        folderId: validated.folderId ?? null,
        actor: {
          id: context.user.id,
          name: context.user.name || null,
          email: context.user.email,
          scope: contentScopeForRole(context.role),
        },
      });
    }

    if (!result) {
      return {
        success: false,
        error: "Failed to add documents",
      };
    }

    if (!result.ok && !(validated.hideFromLibrary && result.error === "noop")) {
      switch (result.error) {
        case "not_found":
          return {
            success: false,
            error:
              "Some documents were not found or you don't have permission to add them",
          };
        case "folder_not_found":
          return {
            success: false,
            error: "Target folder not found in this dataroom",
          };
        case "noop":
          return {
            success: false,
            error: "All selected documents are already in this dataroom",
          };
        case "archived":
        case "conflict":
        case "dataroom_not_found":
        case "document_not_found":
        case "failed":
        case "forbidden":
        default:
          return {
            success: false,
            error: "Failed to add documents",
          };
      }
    }

    const processedDocuments = result.ok ? result.data.processedDocuments : [];
    const addedDocuments = result.ok ? result.data.addedDocuments : [];
    const restoredDocuments = result.ok ? result.data.restoredDocuments : [];
    const targetFolderName = result.ok ? result.data.folderName : null;

    if (addedDocuments.length > 0) {
      auditDocsAdded({
        organizationId,
        dataRoomId: validated.dataRoomId,
        user: context.user,
        documents: addedDocuments.map((doc) => ({
          id: doc.id,
          name: doc.name,
          folderName: targetFolderName,
        })),
      });
    }

    if (restoredDocuments.length > 0) {
      auditDocsRestored({
        organizationId,
        dataRoomId: validated.dataRoomId,
        user: context.user,
        documents: restoredDocuments.map((doc) => ({
          id: doc.id,
          name: doc.name,
        })),
      });
    }

    const promptDocumentIds =
      processedDocuments.length > 0
        ? processedDocuments.map((doc) => doc.id)
        : validated.hideFromLibrary
          ? validated.documentIds
          : [];

    return {
      success: true,
      data: {
        promptDocumentIds,
      },
    };
  },
  { minRole: "member" },
);

type LinkPromptDoc = {
  id: string;
  name: string;
  contentType: string | null;
};

const foldersSchema = z.object({
  folderIds: z
    .array(z.string())
    .min(1, "At least one folder ID is required")
    .max(1000, "Too many folders in one request"),
  dataRoomId: dataroomIdSchema,
  targetFolderId: z.string().nullable().optional(),
  organizationId: organizationIdSchema,
  hideFromLibrary: z.boolean().optional(),
});

interface FoldersOptions {
  folderIds: string[];
  dataRoomId: string;
  targetFolderId?: string | null | undefined;
  organizationId: string;
  hideFromLibrary?: boolean | undefined;
}

export const addFolders = withActionAuthAndOrg<
  FoldersOptions,
  {
    promptDocuments: LinkPromptDoc[];
    sourceDocumentIds?: string[] | undefined;
  }
>(
  async (
    context: OrgActionContext,
    params: FoldersOptions,
  ): Promise<
    ActionOutcome<{
      promptDocuments: LinkPromptDoc[];
      sourceDocumentIds?: string[] | undefined;
    }>
  > => {
    const validated = foldersSchema.parse(params);

    const organizationId = context.organization.id;

    const writableError = await dataroomWritableError(
      validated.dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (writableError) {
      return {
        success: false,
        error: writableError,
      };
    }

    const targetFolderId = validated.targetFolderId;
    if (targetFolderId) {
      const targetFolder = await db.query.node.findFirst({
        columns: { id: true, name: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, targetFolderId),
              eq(t.dataRoomId, validated.dataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "active"),
            ),
        },
      });

      if (!targetFolder) {
        return {
          success: false,
          error: "Target folder not found in this dataroom",
        };
      }
    }

    const folders = await db.query.node.findMany({
      columns: {
        id: true,
        name: true,
        parentId: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, validated.folderIds),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });

    if (folders.length !== validated.folderIds.length) {
      return {
        success: false,
        error:
          "Some folders were not found or you don't have permission to add them",
      };
    }

    if (validated.hideFromLibrary) {
      let atomicResult!: Awaited<ReturnType<typeof addFoldersWithContents>>;
      try {
        await db.transaction(async (tx) => {
          atomicResult = await addFoldersWithContents({
            organizationId,
            dataRoomId: validated.dataRoomId,
            folderIds: validated.folderIds,
            ownerId: context.user.id,
            actorScope: contentScopeForRole(context.role),
            targetFolderId: validated.targetFolderId || null,
            client: tx,
          });
          const finalize = await finalizeFolderMoveTx(
            tx,
            organizationId,
            atomicResult.sourceDocumentIds,
            validated.folderIds,
            context.user.id,
          );
          if (!finalize.ok) throw new Error(finalize.error);
        });
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Items were added to the dataroom but could not be removed from All Documents",
        };
      }
      auditFoldersCreated({
        organizationId,
        dataRoomId: validated.dataRoomId,
        user: context.user,
        folders: atomicResult.auditCreatedFolders,
      });
      auditDocsAdded({
        organizationId,
        dataRoomId: validated.dataRoomId,
        user: context.user,
        documents: atomicResult.auditAddedDocuments,
      });
      return {
        success: true,
        data: {
          promptDocuments: atomicResult.promptDocs,
          sourceDocumentIds: atomicResult.sourceDocumentIds,
        },
      };
    }

    const { promptDocs, auditCreatedFolders, auditAddedDocuments } =
      await addFoldersWithContents({
        organizationId,
        dataRoomId: validated.dataRoomId,
        folderIds: validated.folderIds,
        ownerId: context.user.id,
        actorScope: contentScopeForRole(context.role),
        targetFolderId: validated.targetFolderId || null,
      });

    auditFoldersCreated({
      organizationId,
      dataRoomId: validated.dataRoomId,
      user: context.user,
      folders: auditCreatedFolders,
    });

    auditDocsAdded({
      organizationId,
      dataRoomId: validated.dataRoomId,
      user: context.user,
      documents: auditAddedDocuments,
    });

    return {
      success: true,
      data: {
        promptDocuments: promptDocs,
        sourceDocumentIds: undefined,
      },
    };
  },
  { minRole: "member" },
);
