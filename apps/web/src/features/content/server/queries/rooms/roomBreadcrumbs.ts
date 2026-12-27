import "server-only";

import {
  ancestorFolderRows,
  crumbsWithHome,
} from "@/features/content/server/queries/folders/scope/ancestorFolders";
import type { FolderDbStatus } from "@/lib/constants/content";

export async function roomFolderBreadcrumbs(
  folderId: string,
  dataRoomId: string,
  options?: { folderStatus?: FolderDbStatus | undefined },
): Promise<Array<{ id: string | null; name: string }>> {
  const folderStatus = options?.folderStatus ?? "active";
  const ancestors = await ancestorFolderRows(
    folderId,
    { spaceType: "DATAROOM", dataRoomId },
    folderStatus,
  );
  return crumbsWithHome(ancestors);
}
