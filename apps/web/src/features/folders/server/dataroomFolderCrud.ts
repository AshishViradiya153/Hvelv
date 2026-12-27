import "server-only";

import type { TxClient } from "@hvelv/db";

import type { FolderDbStatus } from "@/lib/constants";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import type { ObjectDispatchSubject } from "@/lib/webhooks/objectDispatch";

import {
  createFolderInScope,
  moveFolderInScope,
  type FolderDedupeMode,
  type FolderError,
  type FolderScope,
} from "./folderScopeCore";

export type DataroomFolderDedupeMode = FolderDedupeMode;

export type DataroomFolderError = Exclude<FolderError, "limit_exceeded">;

export type DataroomFolderOutcome<T> =
  { ok: true; data: T } | { ok: false; error: DataroomFolderError };

export interface DataroomFolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  dataRoomId: string;
  createdAt?: Date | undefined;
  updatedAt?: Date | undefined;
}

export async function createDataroomFolderCore(params: {
  dataRoomId: string;
  ownerId: string;
  name: string;
  parentId: string | null;
  /** Callers already have org context, so this is never optional. */
  organizationId: string;
  status?: FolderDbStatus | undefined;
  tags?: string[] | undefined;
  dedupe: DataroomFolderDedupeMode;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  intoSectionId?: string | null | undefined;
  userId?: string | null | undefined;
}): Promise<
  DataroomFolderOutcome<{
    folder: DataroomFolderRecord;
    dispatch: Dispatch | null;
  }>
> {
  const scope: FolderScope = {
    spaceType: "DATAROOM",
    organizationId: params.organizationId,
    dataRoomId: params.dataRoomId,
  };
  const result = await createFolderInScope(scope, params, {
    beforeTx: async (tx) => {
      // Serialize against a concurrent archive: pre-tx writability checks
      // alone race the archive UPDATE (placements must not land after).
      const { lockWritableRoomTx } =
        await import("@/features/datarooms/server");
      await lockWritableRoomTx(tx, params.dataRoomId, params.organizationId);
      return null;
    },
    afterCreate: async (tx, createdId, parentId) => {
      const { syncNewContentLinkPerms } =
        await import("@/features/sharing/server");
      await syncNewContentLinkPerms({
        client: tx,
        dataRoomId: params.dataRoomId,
        folders: [{ roomFolderId: createdId, parentRoomFolderId: parentId }],
      });
    },
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.error === "limit_exceeded" ? "failed" : result.error,
    };
  }
  const { folder, dispatch } = result.data;
  return {
    ok: true,
    data: {
      folder: {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        dataRoomId: params.dataRoomId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
      },
      dispatch,
    },
  };
}

export async function moveDataroomFolderCore(
  tx: TxClient,
  params: {
    dataRoomId: string;
    organizationId: string;
    folderId: string;
    newParentId?: string | null | undefined;
    newName?: string | undefined;
    dedupe: DataroomFolderDedupeMode;
    userId?: string | null | undefined;
  },
): Promise<
  DataroomFolderOutcome<{
    folder: DataroomFolderRecord;
    folderSubject: ObjectDispatchSubject | null;
    updatedFields: string[];
  }>
> {
  const scope: FolderScope = {
    spaceType: "DATAROOM",
    organizationId: params.organizationId,
    dataRoomId: params.dataRoomId,
  };
  const result = await moveFolderInScope(tx, scope, params);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error === "limit_exceeded" ? "failed" : result.error,
    };
  }
  const { folder, folderSubject, updatedFields } = result.data;
  return {
    ok: true,
    data: {
      folder: {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        dataRoomId: params.dataRoomId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
      },
      folderSubject,
      updatedFields,
    },
  };
}
