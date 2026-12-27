import "server-only";

import type { Folder } from "@/features/folders/server/folders.service";

export function toFolder(folder: Folder) {
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    dataroomId: folder.dataroomId,
    space: folder.space,
    createdAt: folder.createdAt.toISOString(),
    updatedAt: folder.updatedAt.toISOString(),
  };
}

export const FOLDER_FIELDS_ALLOWED = [
  "id",
  "name",
  "parentId",
  "dataroomId",
  "space",
  "createdAt",
  "updatedAt",
] as const;
