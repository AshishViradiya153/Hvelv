"use server";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { moveLibraryItems } from "@/features/content/server/move/moveLibraryItems";
import { publicErrorMessage } from "@/lib/api/errors";

import { checkBulkLimit, dedupeIds } from "./_bulk";

interface MoveItemsOptions {
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
  targetFolderId: string | null;
  organizationId: string;
}

export const moveItemsToFolder = withActionAuthAndOrg<MoveItemsOptions, void>(
  async (context, params): Promise<ActionOutcome<void>> => {
    const documentIds = dedupeIds(params.documentIds);
    const folderIds = dedupeIds(params.folderIds);
    const { targetFolderId, organizationId } = params;
    const limitError = checkBulkLimit(documentIds, folderIds);
    if (limitError) return limitError;
    try {
      const result = await moveLibraryItems({
        documentIds,
        folderIds,
        targetFolderId,
        organizationId,
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      });
      if (result.success) {
        return { success: true, data: undefined };
      }
      return { success: false, error: result.error };
    } catch (error) {
      console.error("Error moving items to folder:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          "Failed to move items to folder",
          "moveFolder",
        ),
        code: "internal_error",
      };
    }
  },
  { minRole: "member" },
);
