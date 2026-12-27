"use server";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { isCapError } from "@/features/billing/server/assertPlanLimit";
import { NodeRestoreMissingError } from "@/features/content/server/nodes/service";
import { restoreLibraryItems } from "@/features/content/server/restore/restoreLibraryItems";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

import { checkBulkLimit, dedupeBulk } from "./_bulk";

interface RestoreLibraryItemsOptions {
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
  organizationId: string;
}

export const restoreItems = withActionAuthAndOrg<
  RestoreLibraryItemsOptions,
  void
>(
  async (context, params): Promise<ActionOutcome<void>> => {
    const { uniqueDocumentIds: documentIds, uniqueFolderIds: folderIds } =
      dedupeBulk(params);
    const limitError = checkBulkLimit(documentIds, folderIds);
    if (limitError) return limitError;

    const dispatches: Dispatch[] = [];
    try {
      const result = await restoreLibraryItems({
        organizationId: params.organizationId,
        documentIds,
        folderIds,
        userId: context.user.id,
        dispatches,
      });
      if (!result.ok) {
        return {
          success: false,
          error: result.error,
          code: result.code,
        };
      }
    } catch (error) {
      if (isCapError(error)) {
        return { success: false, error: error.message, code: error.code };
      }
      // Parent deleted mid-restore: same invalid_state the pre-check returns.
      if (error instanceof NodeRestoreMissingError) {
        return { success: false, error: error.message, code: "invalid_state" };
      }
      console.error("Error restoring items:", error);
      return {
        success: false,
        error: "Failed to restore items",
        code: "internal_error",
      };
    }

    return { success: true, data: undefined };
  },
  { minRole: "member" },
);
