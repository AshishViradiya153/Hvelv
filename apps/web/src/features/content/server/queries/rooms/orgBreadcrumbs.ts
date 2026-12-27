import "server-only";

import {
  ancestorFolderRows,
  crumbsWithHome,
} from "@/features/content/server/queries/folders/scope/ancestorFolders";
import { folderDbStatusFromFilter, type ContentFilter } from "@/lib/constants";

export async function orgFolderBreadcrumbs(
  folderId: string,
  organizationId: string,
  activeFilter: ContentFilter = "organization",
  ownerId?: string,
  ownOnlyUserId?: string,
): Promise<Array<{ id: string | null; name: string }>> {
  const status = folderDbStatusFromFilter(activeFilter);
  const ancestors = await ancestorFolderRows(
    folderId,
    ownerId
      ? { spaceType: "PERSONAL", organizationId, ownerId }
      : {
          spaceType: "LIBRARY",
          organizationId,
          ...(ownOnlyUserId ? { ownerId: ownOnlyUserId } : {}),
        },
    status,
  );
  return crumbsWithHome(ancestors);
}
