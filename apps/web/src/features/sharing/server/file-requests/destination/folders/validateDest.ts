import "server-only";

import { db, eq } from "@hvelv/db";

import {
  normalizeFolderId,
  type FileRequestDestination,
} from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";

async function findOrgFolder(
  organizationId: string,
  folderId: string,
): Promise<{ ownerId: string | null } | null> {
  const row = await db.query.node.findFirst({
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
  return row ?? null;
}
export async function isDataRoomInOrganization(
  dataRoomId: string,
  organizationId: string,
): Promise<boolean> {
  const row = await db.query.dataRoom.findFirst({
    columns: { id: true },
    where: { id: dataRoomId, organizationId },
  });
  return Boolean(row);
}
export async function isRoomFolderInRoom(
  roomFolderId: string,
  dataRoomId: string,
): Promise<boolean> {
  const row = await db.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, roomFolderId),
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  return Boolean(row);
}
export type FileRequestDestMessages = {
  collectDestinationBoth: string;
  selectRoomRequired: string;
  dataRoomNotFound: string;
  folderNotInSelectedDataRoom: string;
  folderNotFound: string;
};
export async function validateFileRequestDest(
  organizationId: string,
  input: FileRequestDestination,
  messages: FileRequestDestMessages,
): Promise<
  | {
      success: true;
      destination: FileRequestDestination;
    }
  | {
      success: false;
      error: string;
    }
> {
  // Root sentinels ("__root__", "__dr_root__", "", whitespace) mean
  // library/room root - never validate them as real folder ids.
  const dataRoomId = input.fileRequestDataRoomId?.trim() || null;
  const orgFolderId = normalizeFolderId(input.fileRequestNodeId);
  const dataRoomFolderId = normalizeFolderId(input.fileRequestDataRoomNodeId);
  const hasDataRoom = Boolean(dataRoomId);
  const hasOrgFolder = orgFolderId != null;
  if (hasDataRoom && hasOrgFolder) {
    return { success: false, error: messages.collectDestinationBoth };
  }
  if (dataRoomFolderId && !hasDataRoom) {
    return {
      success: false,
      error: messages.selectRoomRequired,
    };
  }
  if (hasDataRoom) {
    const roomOk = await isDataRoomInOrganization(
      defined(dataRoomId),
      organizationId,
    );
    if (!roomOk) {
      return { success: false, error: messages.dataRoomNotFound };
    }
    if (dataRoomFolderId) {
      const folderOk = await isRoomFolderInRoom(
        dataRoomFolderId,
        defined(dataRoomId),
      );
      if (!folderOk) {
        return {
          success: false,
          error: messages.folderNotInSelectedDataRoom,
        };
      }
    }
    return {
      success: true,
      destination: {
        fileRequestNodeId: null,
        fileRequestDataRoomId: dataRoomId,
        fileRequestDataRoomNodeId: dataRoomFolderId,
      },
    };
  }
  if (hasOrgFolder) {
    const folder = await findOrgFolder(organizationId, orgFolderId);
    // must not land (attributed) in a colleague's library folder.
    if (!folder) {
      return { success: false, error: messages.folderNotFound };
    }
    return {
      success: true,
      destination: {
        fileRequestNodeId: orgFolderId,
        fileRequestDataRoomId: null,
        fileRequestDataRoomNodeId: null,
      },
    };
  }
  return {
    success: true,
    destination: {
      fileRequestNodeId: null,
      fileRequestDataRoomId: null,
      fileRequestDataRoomNodeId: null,
    },
  };
}
