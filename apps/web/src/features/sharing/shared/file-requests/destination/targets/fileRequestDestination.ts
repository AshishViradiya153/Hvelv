import {
  DATAROOM_FOLDER_ROOT,
  ORG_FOLDER_ROOT,
} from "@/features/sharing/shared/file-requests/destination/folders/folderLabels.ts";

export type FileRequestDestinationMode = "all_documents" | "dataroom";

const NODE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function normalizeFolderId(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (
    trimmed === ORG_FOLDER_ROOT ||
    trimmed === DATAROOM_FOLDER_ROOT ||
    trimmed === "root" ||
    trimmed === "null" ||
    trimmed === "undefined"
  ) {
    return null;
  }
  return trimmed;
}

export function destRoomId(dataRoomId?: string | null): string | null {
  return dataRoomId?.trim() || null;
}

/** Folder dest on a collect link; null is org/room root. */
export function destFolderIdFromLink(link: {
  dataRoomId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
}): string | null {
  return destRoomId(link.dataRoomId)
    ? normalizeFolderId(link.fileRequestDataRoomNodeId)
    : normalizeFolderId(link.fileRequestNodeId);
}

/** Parent from API/TUS. `null` = dest root; `undefined` = malformed. */
export function parseParentInput(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string") return undefined;
  const id = normalizeFolderId(raw);
  if (id == null) return null;
  if (!NODE_ID_RE.test(id)) return undefined;
  return id;
}

export function isPublicId(raw: string | null | undefined): raw is string {
  return typeof raw === "string" && NODE_ID_RE.test(raw);
}

export function coerceRoomFolderSelection(
  folderId: string | null | undefined,
  folders: ReadonlyArray<{ id: string }>,
  loaded: boolean,
): string {
  const id = normalizeFolderId(folderId);
  if (id == null) return DATAROOM_FOLDER_ROOT;
  if (!loaded || folders.some((folder) => folder.id === id)) return id;
  return DATAROOM_FOLDER_ROOT;
}

export function roomFolderIdFromPicker(id: string | null): string {
  return id ?? DATAROOM_FOLDER_ROOT;
}

export interface FileRequestDestination {
  fileRequestNodeId: string | null;
  fileRequestDataRoomId: string | null;
  fileRequestDataRoomNodeId: string | null;
}

export function toFileRequestDestination(input: {
  mode: FileRequestDestinationMode;
  orgFolderId: string | null;
  dataRoomId: string | null;
  dataRoomFolderId: string;
}): FileRequestDestination {
  if (input.mode === "dataroom") {
    return {
      fileRequestNodeId: null,
      fileRequestDataRoomId: destRoomId(input.dataRoomId),
      fileRequestDataRoomNodeId: normalizeFolderId(input.dataRoomFolderId),
    };
  }

  return {
    fileRequestNodeId: normalizeFolderId(input.orgFolderId),
    fileRequestDataRoomId: null,
    fileRequestDataRoomNodeId: null,
  };
}

export function needsFileRequestDataRoom(input: {
  mode: FileRequestDestinationMode;
  dataRoomId: string | null;
}): boolean {
  return input.mode === "dataroom" && !input.dataRoomId;
}

export function fileRequestDestFromLink(link: {
  dataRoomId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
}): {
  mode: FileRequestDestinationMode;
  orgFolderId: string | null;
  dataRoomId: string | null;
  dataRoomFolderId: string;
} {
  const dataRoomId = destRoomId(link.dataRoomId);
  if (dataRoomId) {
    const dataRoomFolderId = normalizeFolderId(link.fileRequestDataRoomNodeId);
    return {
      mode: "dataroom",
      orgFolderId: null,
      dataRoomId,
      dataRoomFolderId: dataRoomFolderId ?? DATAROOM_FOLDER_ROOT,
    };
  }

  return {
    mode: "all_documents",
    orgFolderId: normalizeFolderId(link.fileRequestNodeId),
    dataRoomId: null,
    dataRoomFolderId: DATAROOM_FOLDER_ROOT,
  };
}
