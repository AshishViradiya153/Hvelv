"use server";

import { z } from "zod";

import { db, eq } from "@hvelv/db";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  actionRoomActor,
  type RoomActor,
} from "@/features/datarooms/server/rooms/orgAccess";
import { transferDocsDb } from "@/features/datarooms/server/transfer/transferDocuments";
import { transferFoldersDb } from "@/features/datarooms/server/transfer/transferFoldersNative";
import {
  assertPairAccess,
  assertTargetFolder,
  SAME_ROOM_ERROR,
} from "@/features/datarooms/server/transfer/transferGuards";
import { auditTransferred } from "@/lib/audit/dataroomAdminAudit";
import { defined } from "@/lib/defined";

const distinctRefine = {
  error: SAME_ROOM_ERROR,
  path: ["targetDataRoomId"] satisfies PropertyKey[],
};
async function resolveTransferAuditNames(params: {
  sourceDataRoomId: string;
  targetDataRoomId: string;
  targetFolderId: string | null;
}) {
  const [sourceRoom, targetRoom, targetFolder] = await Promise.all([
    db.query.dataRoom.findFirst({
      columns: { name: true },
      where: { id: params.sourceDataRoomId },
    }),
    db.query.dataRoom.findFirst({
      columns: { name: true },
      where: { id: params.targetDataRoomId },
    }),
    params.targetFolderId
      ? db.query.node.findFirst({
          columns: { name: true },
          where: { RAW: (t) => eq(t.id, defined(params.targetFolderId)) },
        })
      : Promise.resolve(null),
  ]);
  return {
    sourceDataRoomName: sourceRoom?.name ?? "Unknown dataroom",
    targetDataRoomName: targetRoom?.name ?? "Unknown dataroom",
    targetFolderName: targetFolder?.name ?? null,
  };
}
async function gateTransfer(
  organizationId: string,
  validated: {
    sourceDataRoomId: string;
    targetDataRoomId: string;
    targetFolderId?: string | null | undefined;
  },
  actor: RoomActor,
): Promise<string | null> {
  const accessErr = await assertPairAccess(
    organizationId,
    validated.sourceDataRoomId,
    validated.targetDataRoomId,
    actor,
  );
  if (accessErr) {
    return accessErr;
  }
  return assertTargetFolder(
    validated.targetDataRoomId,
    validated.targetFolderId,
  );
}
const docsSchema = z
  .object({
    sourceDataRoomId: z.string().min(1),
    targetDataRoomId: z.string().min(1),
    documentIds: z.array(z.string()).min(1).max(1000),
    targetFolderId: z.string().nullable().optional(),
    mode: z.enum(["copy", "move"]),
    organizationId: organizationIdSchema,
  })
  .refine((d) => d.sourceDataRoomId !== d.targetDataRoomId, distinctRefine);
interface TransferDocsOptions {
  sourceDataRoomId: string;
  targetDataRoomId: string;
  documentIds: string[];
  targetFolderId?: string | null | undefined;
  mode: "copy" | "move";
  organizationId: string;
}
export const transferRoomDocs = withActionAuthAndOrg<
  TransferDocsOptions,
  {
    promptDocumentIds: string[];
    addedCount: number;
  }
>(
  async (
    context: OrgActionContext,
    params: TransferDocsOptions,
  ): Promise<
    ActionOutcome<{
      promptDocumentIds: string[];
      addedCount: number;
    }>
  > => {
    const validated = docsSchema.parse(params);
    const organizationId = context.organization.id;
    const gateErr = await gateTransfer(
      organizationId,
      validated,
      actionRoomActor(context),
    );
    if (gateErr) {
      return { success: false, error: gateErr };
    }
    const uniqueDocumentIds = [...new Set(validated.documentIds)];
    const [sourceDocuments, result, transferNames] = await Promise.all([
      db.query.document.findMany({
        columns: { id: true, name: true },
        where: { organizationId, id: { in: uniqueDocumentIds } },
      }),
      transferDocsDb({
        organizationId,
        sourceDataRoomId: validated.sourceDataRoomId,
        targetDataRoomId: validated.targetDataRoomId,
        documentIds: uniqueDocumentIds,
        targetFolderId: validated.targetFolderId ?? null,
        mode: validated.mode,
      }),
      resolveTransferAuditNames({
        sourceDataRoomId: validated.sourceDataRoomId,
        targetDataRoomId: validated.targetDataRoomId,
        targetFolderId: validated.targetFolderId ?? null,
      }),
    ]);
    if (!result.ok) {
      return { success: false, error: result.error };
    }
    // Audit placements actually added, plus (move) source removals: an
    // all-present copy merges tags but transfers nothing, while a move
    // onto already-present docs still destroys the source placements.
    const addedDocumentIds = new Set([
      ...result.promptDocIds,
      ...result.removedDocumentIds,
    ]);
    auditTransferred({
      organizationId,
      sourceRoomId: validated.sourceDataRoomId,
      targetRoomId: validated.targetDataRoomId,
      sourceRoomName: transferNames.sourceDataRoomName,
      targetRoomName: transferNames.targetDataRoomName,
      user: context.user,
      items: sourceDocuments
        .filter((document) => addedDocumentIds.has(document.id))
        .map((document) => ({
          id: document.id,
          name: document.name,
          type: "document" as const,
          mode: validated.mode,
          targetFolderName: transferNames.targetFolderName,
        })),
    });
    return {
      success: true,
      data: {
        promptDocumentIds: result.promptDocIds,
        addedCount: result.addedToTarget,
      },
    };
  },
  { minRole: "member" },
);
const foldersSchema = z
  .object({
    sourceDataRoomId: z.string().min(1),
    targetDataRoomId: z.string().min(1),
    roomFolderIds: z.array(z.string()).min(1).max(1000),
    targetFolderId: z.string().nullable().optional(),
    mode: z.enum(["copy", "move"]),
    organizationId: organizationIdSchema,
  })
  .refine((d) => d.sourceDataRoomId !== d.targetDataRoomId, distinctRefine);
interface TransferFoldersOptions {
  sourceDataRoomId: string;
  targetDataRoomId: string;
  roomFolderIds: string[];
  targetFolderId?: string | null | undefined;
  mode: "copy" | "move";
  organizationId: string;
}
type LinkPromptDoc = {
  id: string;
  name: string;
  contentType: string | null;
};
export const transferRoomFolders = withActionAuthAndOrg<
  TransferFoldersOptions,
  {
    promptDocuments: LinkPromptDoc[];
  }
>(
  async (
    context: OrgActionContext,
    params: TransferFoldersOptions,
  ): Promise<
    ActionOutcome<{
      promptDocuments: LinkPromptDoc[];
    }>
  > => {
    const validated = foldersSchema.parse(params);
    const organizationId = context.organization.id;
    const gateErr = await gateTransfer(
      organizationId,
      validated,
      actionRoomActor(context),
    );
    if (gateErr) {
      return { success: false, error: gateErr };
    }
    const [result, transferNames] = await Promise.all([
      transferFoldersDb({
        organizationId,
        sourceDataRoomId: validated.sourceDataRoomId,
        targetDataRoomId: validated.targetDataRoomId,
        sourceRootFolderIds: validated.roomFolderIds,
        targetParentFolderId: validated.targetFolderId ?? null,
        ownerId: context.user.id,
        actorUserId: context.user.id,
        mode: validated.mode,
      }),
      resolveTransferAuditNames({
        sourceDataRoomId: validated.sourceDataRoomId,
        targetDataRoomId: validated.targetDataRoomId,
        targetFolderId: validated.targetFolderId ?? null,
      }),
    ]);
    if (!result.ok) {
      return { success: false, error: result.error };
    }
    auditTransferred({
      organizationId,
      sourceRoomId: validated.sourceDataRoomId,
      targetRoomId: validated.targetDataRoomId,
      sourceRoomName: transferNames.sourceDataRoomName,
      targetRoomName: transferNames.targetDataRoomName,
      user: context.user,
      items: [
        ...result.transferredFolders.map((folder) => ({
          id: folder.id,
          destinationId: result.folderIdMap[folder.id] ?? folder.id,
          name: folder.name,
          type: "folder" as const,
          mode: validated.mode,
          targetFolderName: transferNames.targetFolderName,
        })),
        ...result.transferredDocuments.map((document) => ({
          id: document.id,
          name: document.name,
          type: "document" as const,
          mode: validated.mode,
          targetFolderName: transferNames.targetFolderName,
        })),
      ],
    });
    return {
      success: true,
      data: {
        promptDocuments: result.promptDocs,
      },
    };
  },
  { minRole: "member" },
);
